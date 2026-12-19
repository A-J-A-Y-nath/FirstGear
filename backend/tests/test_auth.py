"""Authentication lifecycle tests: setup, login, me, invalid login, and logout revocation."""

from fastapi.testclient import TestClient

from app.core.roles import UserRole


def test_login_me_and_logout_revocation(client: TestClient, create_test_user) -> None:
    create_test_user(
        email="owner@example.com",
        password="StrongPassword!123",
        role=UserRole.ADMIN_OWNER,
        full_name="Test Owner",
    )

    # Wrong password rejected
    bad_login = client.post(
        "/api/v1/auth/login",
        json={"email": "owner@example.com", "password": "WrongPassword"},
    )
    assert bad_login.status_code == 401
    assert bad_login.json()["error"]["code"] == "INVALID_CREDENTIALS"

    # Valid login returns token and user profile
    login_resp = client.post(
        "/api/v1/auth/login",
        json={"email": "owner@example.com", "password": "StrongPassword!123"},
    )
    assert login_resp.status_code == 200
    token = login_resp.json()["data"]["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # Current user endpoint works
    me_resp = client.get("/api/v1/auth/me", headers=headers)
    assert me_resp.status_code == 200
    assert me_resp.json()["data"]["role"] == "admin_owner"

    # Logout revokes the token server-side
    logout_resp = client.post("/api/v1/auth/logout", headers=headers)
    assert logout_resp.status_code == 200

    # Reusing revoked token fails
    revoked_resp = client.get("/api/v1/auth/me", headers=headers)
    assert revoked_resp.status_code == 401
    assert revoked_resp.json()["error"]["code"] == "TOKEN_REVOKED"


def test_unauthenticated_me_rejected(client: TestClient) -> None:
    resp = client.get("/api/v1/auth/me")
    assert resp.status_code == 401
    assert resp.json()["error"]["code"] == "AUTH_REQUIRED"


def test_public_register_creates_learner_parent_only(client: TestClient) -> None:
    # Even if a caller passes a privileged role, server forces learner_parent
    reg_resp = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "New Learner",
            "email": "new.learner@example.com",
            "password": "StrongPassword!123",
            "role": "admin_owner",
        },
    )
    assert reg_resp.status_code == 201, reg_resp.text
    data = reg_resp.json()["data"]
    assert data["user"]["role"] == "learner_parent"
    token = data["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # Token works on /auth/me and is denied on /admin/overview
    me_resp = client.get("/api/v1/auth/me", headers=headers)
    assert me_resp.status_code == 200
    assert me_resp.json()["data"]["role"] == "learner_parent"
    assert client.get("/api/v1/admin/overview", headers=headers).status_code == 403

    # Duplicate email returns 409
    dup_resp = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Duplicate Learner",
            "email": "new.learner@example.com",
            "password": "StrongPassword!123",
        },
    )
    assert dup_resp.status_code == 409
    assert dup_resp.json()["error"]["code"] == "EMAIL_ALREADY_EXISTS"
