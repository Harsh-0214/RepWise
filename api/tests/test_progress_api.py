from collections.abc import Callable

import psycopg
from fastapi.testclient import TestClient

from tests.conftest import exercise_id

MakeClient = Callable[..., TestClient]


def log_workout(
    client: TestClient,
    sets: list[tuple[int, float, int, bool]],
    days_ago: int = 0,
    db: psycopg.Connection | None = None,
) -> int:
    """Log a finished workout. sets = [(exercise_id, weight_kg, reps, is_warmup)]."""
    workout = client.post("/workouts", json={}).json()
    for ex, weight, reps, warmup in sets:
        client.post(
            f"/workouts/{workout['id']}/sets",
            json={"exercise_id": ex, "weight_kg": weight, "reps": reps, "is_warmup": warmup},
        )
    client.patch(f"/workouts/{workout['id']}", json={"finished": True})
    if days_ago and db is not None:
        db.execute(
            "UPDATE workouts SET started_at = now() - make_interval(days => %s), "
            "ended_at = now() - make_interval(days => %s) + interval '1 hour' WHERE id = %s",
            (days_ago, days_ago, workout["id"]),
        )
        db.execute(
            "UPDATE workout_sets SET completed_at = now() - make_interval(days => %s) "
            "WHERE workout_id = %s",
            (days_ago, workout["id"]),
        )
        db.commit()
    return workout["id"]


def test_exercise_progress_and_records(make_client: MakeClient, api_db: psycopg.Connection) -> None:
    client = make_client("ana@example.com")
    squat = exercise_id(client, "Back Squat")
    log_workout(client, [(squat, 60, 10, True), (squat, 100, 5, False), (squat, 100, 5, False)],
                days_ago=7, db=api_db)  # fmt: skip
    log_workout(client, [(squat, 105, 5, False), (squat, 110, 2, False)])

    progress = client.get(f"/progress/exercise/{squat}").json()

    assert progress["name"] == "Back Squat"
    assert [s["best_weight_kg"] for s in progress["sessions"]] == [100, 105]  # oldest first
    assert progress["sessions"][0]["estimated_1rm_kg"] == 116.7
    assert progress["sessions"][0]["volume_kg"] == 1000  # warm-up left out
    assert progress["sessions"][1]["estimated_1rm_kg"] == 122.5  # 105x5 beats 110x2
    assert progress["records"] == {
        "heaviest_weight_kg": 110,
        "best_estimated_1rm_kg": 122.5,
        "most_reps": 5,
        "best_session_volume_kg": 1000,
    }


def test_exercise_progress_with_no_history(make_client: MakeClient) -> None:
    client = make_client("ana@example.com")
    bench = exercise_id(client, "Barbell Bench Press")

    progress = client.get(f"/progress/exercise/{bench}").json()

    assert progress["sessions"] == []
    assert progress["records"]["heaviest_weight_kg"] is None
    assert client.get("/progress/exercise/999999").status_code == 404


def test_logged_exercises(make_client: MakeClient) -> None:
    client = make_client("ana@example.com")
    squat = exercise_id(client, "Back Squat")
    bench = exercise_id(client, "Barbell Bench Press")
    log_workout(client, [(squat, 100, 5, False)])
    log_workout(client, [(bench, 80, 5, False), (squat, 100, 5, False)])

    logged = client.get("/progress/exercises").json()

    by_name = {e["name"]: e for e in logged}
    assert set(by_name) == {"Back Squat", "Barbell Bench Press"}
    assert by_name["Back Squat"]["session_count"] == 2


def test_weekly_volume_by_muscle(make_client: MakeClient, api_db: psycopg.Connection) -> None:
    client = make_client("ana@example.com")
    squat = exercise_id(client, "Back Squat")
    bench = exercise_id(client, "Barbell Bench Press")
    log_workout(client, [(squat, 100, 5, False), (squat, 100, 5, False), (bench, 50, 10, True)])
    log_workout(client, [(bench, 80, 5, False)], days_ago=70, db=api_db)  # outside 8 weeks

    volume = client.get("/progress/volume", params={"weeks": 8}).json()

    assert [(v["muscle_group"], v["sets"], v["volume_kg"]) for v in volume] == [("quads", 2, 1000)]
    assert client.get("/progress/volume", params={"weeks": 53}).status_code == 422


def test_progress_is_private(make_client: MakeClient) -> None:
    ana = make_client("ana@example.com")
    ben = make_client("ben@example.com")
    squat = exercise_id(ana, "Back Squat")
    log_workout(ana, [(squat, 100, 5, False)])
    secret = ana.post(
        "/exercises", json={"name": "Ana Lift", "muscle_group": "core", "equipment": "other"}
    ).json()

    assert ben.get(f"/progress/exercise/{squat}").json()["sessions"] == []
    assert ben.get(f"/progress/exercise/{secret['id']}").status_code == 404
    assert ben.get("/progress/exercises").json() == []
    assert ben.get("/progress/volume").json() == []
    assert ben.get("/progress/records").json() == []


def test_recent_records(make_client: MakeClient, api_db: psycopg.Connection) -> None:
    client = make_client("ana@example.com")
    squat = exercise_id(client, "Back Squat")
    bench = exercise_id(client, "Barbell Bench Press")
    log_workout(client, [(squat, 100, 5, False), (bench, 60, 8, False)], days_ago=10, db=api_db)
    log_workout(client, [(squat, 105, 5, False), (bench, 55, 8, False)], days_ago=5, db=api_db)
    log_workout(client, [(bench, 62.5, 8, False)])

    records = client.get("/progress/records").json()

    # Newest first; the first session of each lift and the lighter bench day are not records.
    assert [(r["name"], r["weight_kg"], r["reps"]) for r in records] == [
        ("Barbell Bench Press", 62.5, 8),
        ("Back Squat", 105, 5),
    ]
    assert records[1]["estimated_1rm_kg"] == 122.5
    assert records[1]["previous_best_kg"] == 116.7
    assert len(client.get("/progress/records", params={"limit": 1}).json()) == 1
    assert client.get("/progress/records", params={"limit": 0}).status_code == 422
