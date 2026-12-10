from collections.abc import Callable
from datetime import UTC, date, datetime, timedelta

import psycopg
from fastapi.testclient import TestClient

MakeClient = Callable[..., TestClient]


def today() -> date:
    # Test users keep the default UTC time zone, so "today" for them is today in UTC.
    return datetime.now(UTC).date()


def test_save_and_read_a_day(make_client: MakeClient) -> None:
    client = make_client("ana@example.com")
    day = today().isoformat()

    saved = client.put(f"/metrics/{day}", json={"weight_kg": 80.4, "sleep_hours": 7.5})

    assert saved.status_code == 200
    assert saved.json()["weight_kg"] == 80.4
    assert saved.json()["water_ml"] is None
    assert client.get(f"/metrics/{day}").json()["sleep_hours"] == 7.5


def test_put_replaces_the_day(make_client: MakeClient, api_db: psycopg.Connection) -> None:
    client = make_client("ana@example.com")
    day = today().isoformat()
    client.put(f"/metrics/{day}", json={"weight_kg": 80, "water_ml": 2000})

    client.put(f"/metrics/{day}", json={"weight_kg": 79.5})

    body = client.get(f"/metrics/{day}").json()
    assert body["weight_kg"] == 79.5 and body["water_ml"] is None
    assert api_db.execute("SELECT count(*) FROM body_metrics").fetchone()[0] == 1


def test_validation(make_client: MakeClient) -> None:
    client = make_client("ana@example.com")
    day = today().isoformat()

    assert client.put(f"/metrics/{day}", json={}).status_code == 422
    assert client.put(f"/metrics/{day}", json={"weight_kg": 5}).status_code == 422
    assert client.put(f"/metrics/{day}", json={"sleep_hours": 25}).status_code == 422
    future = (today() + timedelta(days=2)).isoformat()
    assert client.put(f"/metrics/{future}", json={"weight_kg": 80}).status_code == 422
    assert client.put("/metrics/not-a-date", json={"weight_kg": 80}).status_code == 422


def test_list_with_seven_day_average(make_client: MakeClient) -> None:
    client = make_client("ana@example.com")
    end = today()
    for i in range(10):  # 10 days ago .. yesterday: 81, 82, ... 90
        day = end - timedelta(days=10 - i)
        client.put(f"/metrics/{day.isoformat()}", json={"weight_kg": 81 + i})

    first = (end - timedelta(days=3)).isoformat()
    days = client.get("/metrics", params={"from": first}).json()

    assert [d["weight_kg"] for d in days] == [88, 89, 90]
    # The first day's average still looks back 7 days (82..88), even though they're not listed.
    assert days[0]["weight_kg_7d_avg"] == 85
    backwards = {"from": "2026-05-01", "to": "2026-04-01"}
    assert client.get("/metrics", params=backwards).status_code == 422


def test_summary(make_client: MakeClient) -> None:
    client = make_client("ana@example.com")
    end = today()
    for i in range(14):
        day = end - timedelta(days=i)
        weight = 80 if i < 7 else 81  # this week 80, last week 81
        client.put(f"/metrics/{day.isoformat()}", json={"weight_kg": weight, "sleep_hours": 7})

    summary = client.get("/metrics/summary").json()

    assert summary["weight_7d_avg"] == 80
    assert summary["weight_7d_change"] == -1
    assert summary["latest_weight_kg"] == 80
    assert summary["sleep_7d_avg"] == 7
    assert summary["days_logged_7d"] == 7


def test_summary_with_no_data(make_client: MakeClient) -> None:
    summary = make_client("ana@example.com").get("/metrics/summary").json()

    assert summary["latest_weight_kg"] is None
    assert summary["weight_7d_change"] is None
    assert summary["days_logged_7d"] == 0


def test_delete_day(make_client: MakeClient) -> None:
    client = make_client("ana@example.com")
    day = today().isoformat()
    client.put(f"/metrics/{day}", json={"weight_kg": 80})

    assert client.delete(f"/metrics/{day}").status_code == 204
    assert client.get(f"/metrics/{day}").status_code == 404
    assert client.delete(f"/metrics/{day}").status_code == 404


def test_metrics_are_private(make_client: MakeClient) -> None:
    ana = make_client("ana@example.com")
    ben = make_client("ben@example.com")
    day = today().isoformat()
    ana.put(f"/metrics/{day}", json={"weight_kg": 60})

    assert ben.get(f"/metrics/{day}").status_code == 404
    assert ben.get("/metrics").json() == []
    assert ben.get("/metrics/summary").json()["latest_weight_kg"] is None
    assert ben.delete(f"/metrics/{day}").status_code == 404
    # Ben saving the same date creates his own row; Ana's is untouched.
    ben.put(f"/metrics/{day}", json={"weight_kg": 90})
    assert ana.get(f"/metrics/{day}").json()["weight_kg"] == 60


def test_metrics_need_sign_in_and_are_exported(make_client: MakeClient) -> None:
    assert make_client().get("/metrics").status_code == 401
    client = make_client("ana@example.com")
    client.put(f"/metrics/{today().isoformat()}", json={"weight_kg": 70})

    assert client.get("/me/export").json()["body_metrics"][0]["weight_kg"] == 70
