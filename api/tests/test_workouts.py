from collections.abc import Callable

import psycopg
from fastapi.testclient import TestClient

from tests.conftest import exercise_id

MakeClient = Callable[..., TestClient]


def test_full_workout_flow(make_client: MakeClient) -> None:
    client = make_client("ana@example.com")
    squat = exercise_id(client, "Back Squat")
    assert client.get("/workouts/active").json() is None

    workout = client.post("/workouts", json={}).json()
    assert workout["ended_at"] is None
    assert client.get("/workouts/active").json()["id"] == workout["id"]

    first = client.post(
        f"/workouts/{workout['id']}/sets",
        json={"exercise_id": squat, "weight_kg": 100, "reps": 5, "rpe": 8},
    )
    second = client.post(
        f"/workouts/{workout['id']}/sets",
        json={"exercise_id": squat, "weight_kg": 100, "reps": 4},
    )
    assert first.status_code == second.status_code == 201
    assert first.json()["set_number"] == 1 and second.json()["set_number"] == 2
    assert first.json()["exercise_name"] == "Back Squat"

    finished = client.patch(
        f"/workouts/{workout['id']}", json={"finished": True, "notes": "felt strong"}
    )
    assert finished.status_code == 200
    assert finished.json()["ended_at"] is not None
    assert finished.json()["notes"] == "felt strong"
    assert len(finished.json()["sets"]) == 2
    assert client.get("/workouts/active").json() is None


def test_warmups_do_not_count_towards_volume(make_client: MakeClient) -> None:
    client = make_client("ana@example.com")
    bench = exercise_id(client, "Barbell Bench Press")
    workout = client.post("/workouts", json={}).json()
    sets_path = f"/workouts/{workout['id']}/sets"
    client.post(sets_path, json={"exercise_id": bench, "weight_kg": 40, "reps": 10,
                                 "is_warmup": True})  # fmt: skip
    client.post(sets_path, json={"exercise_id": bench, "weight_kg": 80, "reps": 5})
    client.post(sets_path, json={"exercise_id": bench, "weight_kg": 80, "reps": 5})
    client.patch(f"/workouts/{workout['id']}", json={"finished": True})

    [summary] = client.get("/workouts").json()

    assert summary["set_count"] == 3
    assert summary["volume_kg"] == 800  # 80*5 + 80*5, warm-up left out
    assert summary["exercise_names"] == ["Barbell Bench Press"]


def test_only_one_unfinished_workout_at_a_time(make_client: MakeClient) -> None:
    client = make_client("ana@example.com")
    client.post("/workouts", json={})

    response = client.post("/workouts", json={})

    assert response.status_code == 409


def test_workout_from_template_shows_plan(make_client: MakeClient) -> None:
    client = make_client("ana@example.com")
    bench = exercise_id(client, "Barbell Bench Press")
    template = client.post(
        "/templates", json={"name": "Push", "exercises": [{"exercise_id": bench}]}
    ).json()

    workout = client.post("/workouts", json={"template_id": template["id"]}).json()

    assert workout["template_name"] == "Push"
    assert [p["name"] for p in workout["planned"]] == ["Barbell Bench Press"]


def test_edit_and_delete_set(make_client: MakeClient) -> None:
    client = make_client("ana@example.com")
    squat = exercise_id(client, "Back Squat")
    workout = client.post("/workouts", json={}).json()
    logged = client.post(
        f"/workouts/{workout['id']}/sets", json={"exercise_id": squat, "weight_kg": 100, "reps": 5}
    ).json()

    edited = client.patch(f"/sets/{logged['id']}", json={"reps": 6})
    assert edited.status_code == 200
    assert edited.json()["reps"] == 6 and edited.json()["weight_kg"] == 100

    assert client.delete(f"/sets/{logged['id']}").status_code == 204
    assert client.get(f"/workouts/{workout['id']}").json()["sets"] == []


def test_set_validation(make_client: MakeClient) -> None:
    client = make_client("ana@example.com")
    squat = exercise_id(client, "Back Squat")
    workout = client.post("/workouts", json={}).json()
    path = f"/workouts/{workout['id']}/sets"

    negative_weight = {"exercise_id": squat, "weight_kg": -5, "reps": 5}
    rpe_too_high = {"exercise_id": squat, "weight_kg": 50, "reps": 5, "rpe": 11}
    unknown_exercise = {"exercise_id": 999999, "weight_kg": 50, "reps": 5}
    for body in (negative_weight, rpe_too_high, unknown_exercise):
        assert client.post(path, json=body).status_code == 422


def test_list_filters_by_date_and_hides_unfinished(
    make_client: MakeClient, api_db: psycopg.Connection
) -> None:
    client = make_client("ana@example.com")
    old = client.post("/workouts", json={}).json()
    client.patch(f"/workouts/{old['id']}", json={"finished": True})
    api_db.execute(
        "UPDATE workouts SET started_at = '2026-01-15 18:00+00', ended_at = '2026-01-15 19:00+00' "
        "WHERE id = %s",
        (old["id"],),
    )
    api_db.commit()
    client.post("/workouts", json={})  # unfinished, never listed

    assert [w["id"] for w in client.get("/workouts").json()] == [old["id"]]
    assert client.get("/workouts", params={"from": "2026-01-15", "to": "2026-01-15"}).json()
    assert client.get("/workouts", params={"from": "2026-02-01"}).json() == []


def test_workouts_and_sets_are_private(make_client: MakeClient) -> None:
    ana = make_client("ana@example.com")
    ben = make_client("ben@example.com")
    squat = exercise_id(ana, "Back Squat")
    workout = ana.post("/workouts", json={}).json()
    logged = ana.post(
        f"/workouts/{workout['id']}/sets", json={"exercise_id": squat, "weight_kg": 100, "reps": 5}
    ).json()
    ana.patch(f"/workouts/{workout['id']}", json={"finished": True})

    assert ben.get("/workouts").json() == []
    assert ben.get(f"/workouts/{workout['id']}").status_code == 404
    assert ben.patch(f"/workouts/{workout['id']}", json={"notes": "hi"}).status_code == 404
    assert ben.delete(f"/workouts/{workout['id']}").status_code == 404
    set_body = {"exercise_id": squat, "weight_kg": 1, "reps": 1}
    assert ben.post(f"/workouts/{workout['id']}/sets", json=set_body).status_code == 404
    assert ben.patch(f"/sets/{logged['id']}", json={"reps": 99}).status_code == 404
    assert ben.delete(f"/sets/{logged['id']}").status_code == 404
    assert ana.get(f"/workouts/{workout['id']}").json()["sets"][0]["reps"] == 5


def test_delete_workout(make_client: MakeClient) -> None:
    client = make_client("ana@example.com")
    workout = client.post("/workouts", json={}).json()

    assert client.delete(f"/workouts/{workout['id']}").status_code == 204
    assert client.get(f"/workouts/{workout['id']}").status_code == 404


def test_export_includes_workouts(make_client: MakeClient) -> None:
    client = make_client("ana@example.com")
    squat = exercise_id(client, "Back Squat")
    workout = client.post("/workouts", json={}).json()
    client.post(
        f"/workouts/{workout['id']}/sets", json={"exercise_id": squat, "weight_kg": 100, "reps": 5}
    )

    export = client.get("/me/export").json()

    assert export["workouts"][0]["sets"][0]["exercise"] == "Back Squat"
