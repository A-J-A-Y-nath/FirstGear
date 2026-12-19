"""Tests for Online Practice Tests: RBAC, scoring, review, history, and readiness."""

from fastapi.testclient import TestClient

from app.core.roles import UserRole

PASSWORD = "StrongPassword!123"


def _login(client: TestClient, email: str) -> dict[str, str]:
    resp = client.post("/api/v1/auth/login", json={"email": email, "password": PASSWORD})
    assert resp.status_code == 200
    return {"Authorization": f"Bearer {resp.json()['data']['access_token']}"}


def _sample_question(category: str = "road_signs", text: str = "What does an octagon red sign mean?"):
    return {
        "category": category,
        "difficulty": "easy",
        "question_text": text,
        "explanation": "A red octagonal sign requires a complete stop.",
        "options": [
            {"option_label": "A", "option_text": "Stop completely", "is_correct": True},
            {"option_label": "B", "option_text": "Speed up", "is_correct": False},
            {"option_label": "C", "option_text": "No parking", "is_correct": False},
            {"option_label": "D", "option_text": "One way", "is_correct": False},
        ],
    }


def test_question_bank_rbac_and_validation(client: TestClient, create_test_user) -> None:
    create_test_user("staff@example.com", PASSWORD, UserRole.OFFICE_STAFF)
    create_test_user("inst@example.com", PASSWORD, UserRole.INSTRUCTOR)
    create_test_user("learner@example.com", PASSWORD, UserRole.LEARNER_PARENT)

    staff = _login(client, "staff@example.com")
    inst = _login(client, "inst@example.com")
    learner = _login(client, "learner@example.com")

    # Learner and instructor cannot manage questions
    assert (
        client.post(
            "/api/v1/learner-parent/practice-tests/questions",
            json=_sample_question(),
            headers=learner,
        ).status_code
        == 403
    )
    assert (
        client.get(
            "/api/v1/learner-parent/practice-tests/questions",
            headers=inst,
        ).status_code
        == 403
    )

    # Validation: reject question with two correct options
    bad = _sample_question()
    bad["options"][1]["is_correct"] = True
    resp = client.post(
        "/api/v1/learner-parent/practice-tests/questions",
        json=bad,
        headers=staff,
    )
    assert resp.status_code == 422

    # Validation: reject javascript: image_url
    xss = _sample_question()
    xss["image_url"] = "javascript:alert(1)"
    resp = client.post(
        "/api/v1/learner-parent/practice-tests/questions",
        json=xss,
        headers=staff,
    )
    assert resp.status_code == 422

    # Staff creates valid question
    ok = client.post(
        "/api/v1/learner-parent/practice-tests/questions",
        json=_sample_question(),
        headers=staff,
    )
    assert ok.status_code == 201
    q_id = ok.json()["data"]["id"]

    # Staff soft-archives question
    arch = client.delete(
        f"/api/v1/learner-parent/practice-tests/questions/{q_id}",
        headers=staff,
    )
    assert arch.status_code == 200
    assert arch.json()["data"]["is_active"] is False


def test_full_attempt_scoring_review_and_isolation(client: TestClient, create_test_user) -> None:
    create_test_user("staff@example.com", PASSWORD, UserRole.OFFICE_STAFF)
    create_test_user("learner1@example.com", PASSWORD, UserRole.LEARNER_PARENT)
    create_test_user("learner2@example.com", PASSWORD, UserRole.LEARNER_PARENT)

    staff = _login(client, "staff@example.com")
    learner1 = _login(client, "learner1@example.com")
    learner2 = _login(client, "learner2@example.com")

    # Seed 2 questions across different categories
    assert (
        client.post(
            "/api/v1/learner-parent/practice-tests/questions",
            json=_sample_question("road_signs", "Red octagonal road sign means what?"),
            headers=staff,
        ).status_code
        == 201
    )
    assert (
        client.post(
            "/api/v1/learner-parent/practice-tests/questions",
            json=_sample_question("traffic_signals", "Steady red traffic light means what?"),
            headers=staff,
        ).status_code
        == 201
    )

    # Create a 2-question template
    tmpl_resp = client.post(
        "/api/v1/learner-parent/practice-tests/templates",
        json={
            "title": "Starter Mock Test",
            "question_count": 2,
            "pass_percentage": "60.00",
            "time_limit_minutes": 15,
        },
        headers=staff,
    )
    assert tmpl_resp.status_code == 201
    template_id = tmpl_resp.json()["data"]["id"]

    # Learner 1 starts attempt
    start_resp = client.post(
        "/api/v1/learner-parent/practice-tests/attempts",
        json={"template_id": template_id},
        headers=learner1,
    )
    assert start_resp.status_code == 201
    attempt = start_resp.json()["data"]
    attempt_id = attempt["id"]

    # Active attempt must NOT leak correct answers or explanations
    for q in attempt["answers"]:
        assert q["correct_option_label"] is None
        assert q["explanation"] is None
        assert q["is_correct"] is None

    # Learner 2 cannot view or submit Learner 1's attempt
    assert (
        client.get(
            f"/api/v1/learner-parent/practice-tests/attempts/{attempt_id}",
            headers=learner2,
        ).status_code
        == 403
    )
    assert (
        client.post(
            f"/api/v1/learner-parent/practice-tests/attempts/{attempt_id}/submit",
            json={"answers": []},
            headers=learner2,
        ).status_code
        == 403
    )

    # Learner 1 gets Q1 right (A) and Q2 wrong (B) => 50.00%
    submit_resp = client.post(
        f"/api/v1/learner-parent/practice-tests/attempts/{attempt_id}/submit",
        json={
            "answers": [
                {"question_order": 1, "selected_option_label": "A"},
                {"question_order": 2, "selected_option_label": "B"},
            ]
        },
        headers=learner1,
    )
    assert submit_resp.status_code == 200
    graded = submit_resp.json()["data"]
    assert graded["status"] == "submitted"
    assert graded["correct_count"] == 1
    assert graded["incorrect_count"] == 1
    assert graded["unanswered_count"] == 0
    assert graded["score_percentage"] == "50.00"
    assert graded["passed_internal_check"] is False
    assert "not an official RTO certification" in graded["readiness_disclaimer"]

    # Prevent double submission
    dup = client.post(
        f"/api/v1/learner-parent/practice-tests/attempts/{attempt_id}/submit",
        json={"answers": []},
        headers=learner1,
    )
    assert dup.status_code == 409

    # Incorrect-only review filter returns only 1 item with explanation
    review = client.get(
        f"/api/v1/learner-parent/practice-tests/attempts/{attempt_id}?incorrect_only=true",
        headers=learner1,
    )
    assert review.status_code == 200
    wrong_items = review.json()["data"]["answers"]
    assert len(wrong_items) == 1
    assert wrong_items[0]["correct_option_label"] == "A"
    assert wrong_items[0]["explanation"] is not None

    # History & Readiness
    history = client.get("/api/v1/learner-parent/practice-tests/attempts", headers=learner1)
    assert history.status_code == 200
    assert history.json()["data"]["total"] == 1

    readiness = client.get("/api/v1/learner-parent/practice-tests/readiness", headers=learner1)
    assert readiness.status_code == 200
    rd = readiness.json()["data"]
    assert rd["total_submitted_attempts"] == 1
    assert rd["average_score_percentage"] == "50.00"
    assert rd["readiness_level"] == "developing"
    assert len(rd["weak_categories"]) == 1