"""End-to-end tests for the Student & Enrollment Management module."""

from datetime import datetime, timedelta, timezone
from pathlib import Path

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.roles import UserRole
from app.modules.student_enrollment.seed import seed_defaults


def _login(client: TestClient, email: str, password: str) -> dict[str, str]:
    resp = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200, resp.text
    return {"Authorization": f"Bearer {resp.json()['data']['access_token']}"}


def test_course_seeding_and_admin_management(
    client: TestClient,
    db_session: Session,
    create_test_user,
) -> None:
    added_courses, added_docs = seed_defaults(db_session)
    assert added_courses == 4
    assert added_docs == 6
    # Idempotent
    assert seed_defaults(db_session) == (0, 0)

    pw = "StrongPassword!123"
    create_test_user("admin_se@example.com", pw, UserRole.ADMIN_OWNER)
    create_test_user("staff_se@example.com", pw, UserRole.OFFICE_STAFF)

    admin_hdr = _login(client, "admin_se@example.com", pw)
    staff_hdr = _login(client, "staff_se@example.com", pw)

    # All authenticated users can list seeded courses
    list_resp = client.get("/api/v1/courses", headers=staff_hdr)
    assert list_resp.status_code == 200
    names = {c["name"] for c in list_resp.json()["data"]["items"]}
    assert names == {"Two-Wheeler", "Car Learner", "Car + Licence", "Refresher"}

    # Office staff cannot create courses
    denied = client.post(
        "/api/v1/courses",
        headers=staff_hdr,
        json={
            "code": "weekend_car",
            "name": "Weekend Car",
            "vehicle_category": "car",
            "price_inr": 8000,
            "lesson_count": 10,
            "lesson_duration_minutes": 60,
        },
    )
    assert denied.status_code == 403

    # Admin can create, update, and toggle course active status
    created = client.post(
        "/api/v1/courses",
        headers=admin_hdr,
        json={
            "code": "weekend_car",
            "name": "Weekend Car",
            "vehicle_category": "car",
            "price_inr": 8000,
            "lesson_count": 10,
            "lesson_duration_minutes": 60,
            "included_services": ["Weekend morning slots"],
        },
    )
    assert created.status_code == 201, created.text
    course_id = created.json()["data"]["id"]

    updated = client.patch(
        f"/api/v1/courses/{course_id}",
        headers=admin_hdr,
        json={"price_inr": 8500},
    )
    assert updated.status_code == 200
    assert float(updated.json()["data"]["price_inr"]) == 8500.0

    toggled = client.post(f"/api/v1/courses/{course_id}/toggle-active", headers=admin_hdr)
    assert toggled.status_code == 200
    assert toggled.json()["data"]["is_active"] is False


def test_enquiry_crm_trial_and_duplicate_safe_conversion(
    client: TestClient,
    db_session: Session,
    create_test_user,
) -> None:
    seed_defaults(db_session)
    pw = "StrongPassword!123"
    create_test_user("staff_crm@example.com", pw, UserRole.OFFICE_STAFF)
    inst = create_test_user("inst_crm@example.com", pw, UserRole.INSTRUCTOR)
    staff_hdr = _login(client, "staff_crm@example.com", pw)

    courses = client.get("/api/v1/courses", headers=staff_hdr).json()["data"]["items"]
    car_course = next(c for c in courses if c["code"] == "car_licence")

    overdue_time = (datetime.now(timezone.utc) - timedelta(days=2)).isoformat()
    enq_resp = client.post(
        "/api/v1/enquiries",
        headers=staff_hdr,
        json={
            "full_name": "Rohan Deshmukh",
            "phone": "9876543210",
            "email": "rohan.deshmukh@example.com",
            "source": "whatsapp",
            "interested_vehicle": "car",
            "interested_course_id": car_course["id"],
            "learners_licence_status": "none",
            "pickup_required": True,
            "pickup_location": "Kothrud, Pune",
            "next_follow_up_at": overdue_time,
        },
    )
    assert enq_resp.status_code == 201, enq_resp.text
    enq_id = enq_resp.json()["data"]["id"]
    assert enq_resp.json()["data"]["is_follow_up_overdue"] is True

    # Overdue filter picks it up
    overdue_list = client.get("/api/v1/enquiries?overdue_only=true", headers=staff_hdr)
    assert overdue_list.status_code == 200
    assert overdue_list.json()["data"]["total"] == 1

    # Add follow-up -> transitions NEW -> CONTACTED
    future_time = (datetime.now(timezone.utc) + timedelta(days=2)).isoformat()
    fu_resp = client.post(
        f"/api/v1/enquiries/{enq_id}/follow-ups",
        headers=staff_hdr,
        json={
            "channel": "call",
            "summary": "Requested trial lesson before joining",
            "outcome": "Trial requested",
            "next_follow_up_at": future_time,
        },
    )
    assert fu_resp.status_code == 201
    assert fu_resp.json()["data"]["status"] == "contacted"
    assert fu_resp.json()["data"]["is_follow_up_overdue"] is False

    # Schedule trial -> TRIAL_SCHEDULED
    trial_resp = client.post(
        f"/api/v1/enquiries/{enq_id}/trials",
        headers=staff_hdr,
        json={
            "scheduled_date": "2026-12-22",
            "scheduled_time": "07:30",
            "vehicle_category": "car",
            "instructor_id": str(inst.id),
            "pickup_required": True,
        },
    )
    assert trial_resp.status_code == 201
    assert trial_resp.json()["data"]["status"] == "trial_scheduled"
    trial_id = trial_resp.json()["data"]["trial_lessons"][0]["id"]

    # Complete trial -> TRIAL_COMPLETED
    upd_trial = client.patch(
        f"/api/v1/enquiries/{enq_id}/trials/{trial_id}",
        headers=staff_hdr,
        json={"outcome": "completed_interested", "feedback": "Confident with steering"},
    )
    assert upd_trial.status_code == 200
    assert upd_trial.json()["data"]["status"] == "trial_completed"

    # Convert enquiry to learner + enrollment + unified learner_parent account
    convert_resp = client.post(
        f"/api/v1/enquiries/{enq_id}/convert",
        headers=staff_hdr,
        json={
            "course_id": car_course["id"],
            "assigned_instructor_id": str(inst.id),
            "create_enrollment": True,
            "govt_fee_estimate_inr": 1500,
            "initial_payment_amount_inr": 5000,
            "initial_payment_method": "upi",
            "create_account": True,
            "account_password": "LearnerPassword!123",
        },
    )
    assert convert_resp.status_code == 201, convert_resp.text
    conv_data = convert_resp.json()["data"]
    assert conv_data["reused_existing_learner"] is False
    assert conv_data["enquiry"]["status"] == "converted"
    assert conv_data["enrollment"]["allocated_lesson_credits"] == 20
    assert conv_data["enrollment"]["finance_invoice_ref"].startswith("FIN-PENDING-")
    assert conv_data["enrollment"]["credit_allocation_ref"].startswith("CRD-PENDING-")
    learner_id = conv_data["learner"]["id"]

    # Converting again reuses the existing learner (no duplicate!)
    reconvert = client.post(
        f"/api/v1/enquiries/{enq_id}/convert",
        headers=staff_hdr,
        json={"create_enrollment": False},
    )
    assert reconvert.status_code == 201
    assert reconvert.json()["data"]["reused_existing_learner"] is True
    assert reconvert.json()["data"]["learner"]["id"] == learner_id


def test_rbac_scoping_and_private_document_management(
    client: TestClient,
    db_session: Session,
    create_test_user,
    tmp_path: Path,
    monkeypatch,
) -> None:
    monkeypatch.setenv("DOCUMENT_STORAGE_DIR", str(tmp_path))
    seed_defaults(db_session)
    pw = "StrongPassword!123"
    create_test_user("staff_doc@example.com", pw, UserRole.OFFICE_STAFF)
    inst1 = create_test_user("inst1_doc@example.com", pw, UserRole.INSTRUCTOR)
    create_test_user("inst2_doc@example.com", pw, UserRole.INSTRUCTOR)

    staff_hdr = _login(client, "staff_doc@example.com", pw)
    inst1_hdr = _login(client, "inst1_doc@example.com", pw)
    inst2_hdr = _login(client, "inst2_doc@example.com", pw)

    # Register learner linked to inst1 and a learner_parent login
    learner_resp = client.post(
        "/api/v1/learners",
        headers=staff_hdr,
        json={
            "full_name": "Sneha Patil",
            "phone": "9988776655",
            "email": "sneha.patil@example.com",
            "vehicle_preference": "two_wheeler",
            "assigned_instructor_id": str(inst1.id),
            "create_account": True,
            "account_password": "LearnerPassword!123",
        },
    )
    assert learner_resp.status_code == 201, learner_resp.text
    learner_id = learner_resp.json()["data"]["id"]

    # Assigned instructor sees learner (restricted schema without DOB/address); unassigned gets 0 / 403
    inst1_list = client.get("/api/v1/learners", headers=inst1_hdr)
    assert inst1_list.status_code == 200
    assert inst1_list.json()["data"]["total"] == 1
    assert "date_of_birth" not in inst1_list.json()["data"]["items"][0]

    inst2_list = client.get("/api/v1/learners", headers=inst2_hdr)
    assert inst2_list.json()["data"]["total"] == 0
    assert client.get(f"/api/v1/learners/{learner_id}", headers=inst2_hdr).status_code == 403

    # Instructor cannot access private KYC documents
    assert client.get(f"/api/v1/learners/{learner_id}/documents", headers=inst1_hdr).status_code == 403

    # Learner/Parent logs into unified account, updates permitted fields, uploads document
    lp_hdr = _login(client, "sneha.patil@example.com", "LearnerPassword!123")
    me_resp = client.get("/api/v1/learners/me", headers=lp_hdr)
    assert me_resp.status_code == 200
    assert me_resp.json()["data"]["id"] == learner_id

    upd_me = client.patch(
        "/api/v1/learners/me",
        headers=lp_hdr,
        json={"address": "Baner Road, Pune", "pickup_required": True, "pickup_location": "Baner"},
    )
    assert upd_me.status_code == 200
    assert upd_me.json()["data"]["address"] == "Baner Road, Pune"

    doc_types = client.get("/api/v1/document-types", headers=lp_hdr).json()["data"]
    id_proof = next(t for t in doc_types if t["code"] == "identity_proof")

    # Unsupported file type rejected
    bad_upload = client.post(
        f"/api/v1/learners/{learner_id}/documents",
        headers=lp_hdr,
        data={"document_type_id": id_proof["id"]},
        files={"file": ("script.exe", b"MZbad", "application/octet-stream")},
    )
    assert bad_upload.status_code == 400

    # Valid PDF upload succeeds
    upload_resp = client.post(
        f"/api/v1/learners/{learner_id}/documents",
        headers=lp_hdr,
        data={"document_type_id": id_proof["id"], "document_number": "XXXX-1234"},
        files={"file": ("aadhaar.pdf", b"%PDF-1.4 sample content", "application/pdf")},
    )
    assert upload_resp.status_code == 201, upload_resp.text
    doc_id = upload_resp.json()["data"]["id"]
    assert upload_resp.json()["data"]["status"] == "uploaded"

    # Protected download works for owner and staff, blocked for instructor
    dl_lp = client.get(f"/api/v1/documents/{doc_id}/download", headers=lp_hdr)
    assert dl_lp.status_code == 200
    assert dl_lp.content == b"%PDF-1.4 sample content"
    assert client.get(f"/api/v1/documents/{doc_id}/download", headers=inst1_hdr).status_code == 403

    # Reject requires reason
    bad_reject = client.patch(
        f"/api/v1/documents/{doc_id}/status",
        headers=staff_hdr,
        json={"status": "rejected"},
    )
    assert bad_reject.status_code == 400

    # Verify succeeds
    verify_resp = client.patch(
        f"/api/v1/documents/{doc_id}/status",
        headers=staff_hdr,
        json={"status": "verified"},
    )
    assert verify_resp.status_code == 200
    assert verify_resp.json()["data"]["status"] == "verified"
