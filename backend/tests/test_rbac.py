"""Role-based access control tests across all four FirstGear roles."""

from fastapi.testclient import TestClient

from app.core.roles import UserRole


def _login(client: TestClient, email: str, password: str) -> dict[str, str]:
    resp = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200
    return {"Authorization": f"Bearer {resp.json()['data']['access_token']}"}


def test_role_boundaries(client: TestClient, create_test_user) -> None:
    password = "StrongPassword!123"
    create_test_user("admin@example.com", password, UserRole.ADMIN_OWNER)
    create_test_user("staff@example.com", password, UserRole.OFFICE_STAFF)
    create_test_user("inst@example.com", password, UserRole.INSTRUCTOR)
    create_test_user("learner@example.com", password, UserRole.LEARNER_PARENT)

    admin_headers = _login(client, "admin@example.com", password)
    staff_headers = _login(client, "staff@example.com", password)
    inst_headers = _login(client, "inst@example.com", password)
    learner_headers = _login(client, "learner@example.com", password)

    # Admin can access all module overview endpoints
    assert client.get("/api/v1/admin/overview", headers=admin_headers).status_code == 200
    assert client.get("/api/v1/office-staff/overview", headers=admin_headers).status_code == 200
    assert client.get("/api/v1/instructor/overview", headers=admin_headers).status_code == 200
    assert client.get("/api/v1/learner-parent/overview", headers=admin_headers).status_code == 200

    # Non-admin roles cannot cross into restricted endpoints
    assert client.get("/api/v1/admin/overview", headers=staff_headers).status_code == 403
    assert client.get("/api/v1/office-staff/overview", headers=staff_headers).status_code == 200
    assert client.get("/api/v1/instructor/overview", headers=staff_headers).status_code == 403

    assert client.get("/api/v1/instructor/overview", headers=inst_headers).status_code == 200
    assert client.get("/api/v1/learner-parent/overview", headers=inst_headers).status_code == 403

    assert client.get("/api/v1/learner-parent/overview", headers=learner_headers).status_code == 200
    assert client.get("/api/v1/admin/users", headers=learner_headers).status_code == 403
