from collections.abc import Callable

import psycopg
from fastapi.testclient import TestClient

MakeClient = Callable[..., TestClient]


def test_update_profile_changes_only_sent_fields(make_client: MakeClient) -> None:
    client = make_client("ana@example.com")

    response = client.patch("/me", json={"units": "lb", "timezone": "America/Toronto"})

    assert response.status_code == 200
    body = response.json()
    assert body["units"] == "lb"
    assert body["timezone"] == "America/Toronto"
    assert body["display_name"] == "ana"  # unchanged
    assert body["goal"] == "general"  # unchanged


def test_update_profile_rejects_bad_values(make_client: MakeClient) -> None:
    client = make_client("ana@example.com")

    assert client.patch("/me", json={"units": "stone"}).status_code == 422
    assert client.patch("/me", json={"timezone": "Mars/Olympus"}).status_code == 422


def test_profile_routes_need_sign_in(make_client: MakeClient) -> None:
    client = make_client()

    assert client.get("/me").status_code == 401
    assert client.patch("/me", json={"units": "lb"}).status_code == 401
    assert client.get("/me/export").status_code == 401


def test_export_contains_only_my_data(make_client: MakeClient) -> None:
    ana = make_client("ana@example.com")
    ben = make_client("ben@example.com")
    ana.post("/exercises", json={"name": "Ana Curl", "muscle_group": "biceps", "equipment": "band"})
    ben.post("/exercises", json={"name": "Ben Row", "muscle_group": "back", "equipment": "band"})

    export = ana.get("/me/export").json()

    assert export["account"]["email"] == "ana@example.com"
    assert [e["name"] for e in export["custom_exercises"]] == ["Ana Curl"]


def test_delete_account_needs_password_and_removes_everything(
    make_client: MakeClient, api_db: psycopg.Connection
) -> None:
    ana = make_client("ana@example.com", password="correct-horse")
    make_client("ben@example.com")
    ana.post("/exercises", json={"name": "Ana Curl", "muscle_group": "biceps", "equipment": "band"})

    wrong = ana.request("DELETE", "/me", json={"password": "wrong-horse"})
    assert wrong.status_code == 403

    response = ana.request("DELETE", "/me", json={"password": "correct-horse"})
    assert response.status_code == 204
    assert ana.get("/me").status_code == 401

    emails = [row[0] for row in api_db.execute("SELECT email FROM users").fetchall()]
    assert emails == ["ben@example.com"]
    custom = api_db.execute("SELECT count(*) FROM exercises WHERE is_custom").fetchone()[0]
    assert custom == 0
    assert api_db.execute("SELECT count(*) FROM sessions").fetchone()[0] == 1  # Ben's only
