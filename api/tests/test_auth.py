from collections.abc import Callable

import psycopg
from fastapi.testclient import TestClient

from app.auth import SESSION_COOKIE

MakeClient = Callable[..., TestClient]


def test_register_signs_the_user_in(make_client: MakeClient) -> None:
    client = make_client()

    response = client.post(
        "/auth/register",
        json={"email": " Ana@Example.com ", "password": "correct-horse", "display_name": "Ana"},
    )

    assert response.status_code == 201
    body = response.json()
    assert body["email"] == "ana@example.com"  # trimmed and lower-cased
    assert body["units"] == "kg"
    assert "password" not in str(body)
    cookie = response.headers["set-cookie"]
    assert SESSION_COOKIE in cookie and "HttpOnly" in cookie and "Secure" in cookie
    assert client.get("/me").json()["email"] == "ana@example.com"


def test_password_is_stored_hashed(make_client: MakeClient, api_db: psycopg.Connection) -> None:
    make_client("ana@example.com", password="correct-horse")

    stored = api_db.execute("SELECT password_hash FROM users").fetchone()[0]
    assert stored.startswith("scrypt$") and "correct-horse" not in stored


def test_register_rejects_duplicate_email_any_case(make_client: MakeClient) -> None:
    make_client("ana@example.com")

    response = make_client().post(
        "/auth/register",
        json={"email": "ANA@example.com", "password": "another-pass", "display_name": "Ana 2"},
    )

    assert response.status_code == 409
    assert response.json() == {"detail": "An account with this email already exists"}


def test_register_validates_input(make_client: MakeClient) -> None:
    response = make_client().post(
        "/auth/register", json={"email": "not-an-email", "password": "short", "display_name": ""}
    )

    assert response.status_code == 422
    detail = response.json()["detail"]
    assert "email" in detail and "password" in detail and "display_name" in detail


def test_login_and_logout(make_client: MakeClient) -> None:
    make_client("ana@example.com", password="correct-horse")
    client = make_client()

    assert client.get("/me").status_code == 401
    response = client.post(
        "/auth/login", json={"email": "ANA@example.com", "password": "correct-horse"}
    )
    assert response.status_code == 200
    assert client.get("/me").status_code == 200

    assert client.post("/auth/logout").status_code == 204
    assert client.get("/me").status_code == 401


def test_logout_revokes_the_session_on_the_server(make_client: MakeClient) -> None:
    client = make_client("ana@example.com")
    token = client.cookies.get(SESSION_COOKIE)

    client.post("/auth/logout")

    # Even if someone kept a copy of the old cookie, it no longer works.
    stolen = make_client()
    stolen.cookies.set(SESSION_COOKIE, token)
    assert stolen.get("/me").status_code == 401


def test_login_gives_same_error_for_unknown_email_and_wrong_password(
    make_client: MakeClient,
) -> None:
    make_client("ana@example.com", password="correct-horse")
    client = make_client()

    wrong_password = client.post(
        "/auth/login", json={"email": "ana@example.com", "password": "wrong-horse"}
    )
    unknown_email = client.post(
        "/auth/login", json={"email": "nobody@example.com", "password": "correct-horse"}
    )

    assert wrong_password.status_code == unknown_email.status_code == 401
    assert wrong_password.json() == unknown_email.json() == {"detail": "Wrong email or password"}


def test_expired_session_is_rejected(make_client: MakeClient, api_db: psycopg.Connection) -> None:
    client = make_client("ana@example.com")
    api_db.execute("UPDATE sessions SET expires_at = now() - interval '1 minute'")
    api_db.commit()

    response = client.get("/me")

    assert response.status_code == 401


def test_garbage_cookie_is_rejected(make_client: MakeClient) -> None:
    client = make_client()
    client.cookies.set(SESSION_COOKIE, "made-up-token")

    assert client.get("/me").status_code == 401
