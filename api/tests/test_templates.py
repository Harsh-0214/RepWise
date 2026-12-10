from collections.abc import Callable

from fastapi.testclient import TestClient

from tests.conftest import exercise_id

MakeClient = Callable[..., TestClient]


def push_day(client: TestClient) -> dict:
    return {
        "name": "Push day",
        "exercises": [
            {"exercise_id": exercise_id(client, "Barbell Bench Press"), "target_sets": 3,
             "target_rep_min": 5, "target_rep_max": 8},
            {"exercise_id": exercise_id(client, "Overhead Press"), "target_sets": 3,
             "target_rep_min": 8, "target_rep_max": 12},
        ],
    }  # fmt: skip


def test_create_and_list_templates(make_client: MakeClient) -> None:
    client = make_client("ana@example.com")

    created = client.post("/templates", json=push_day(client))

    assert created.status_code == 201
    template = created.json()
    assert template["name"] == "Push day"
    assert [e["name"] for e in template["exercises"]] == ["Barbell Bench Press", "Overhead Press"]
    assert template["exercises"][0]["target_rep_max"] == 8
    assert [t["id"] for t in client.get("/templates").json()] == [template["id"]]


def test_update_template_replaces_exercises(make_client: MakeClient) -> None:
    client = make_client("ana@example.com")
    template = client.post("/templates", json=push_day(client)).json()
    dips = exercise_id(client, "Chest Dip")

    response = client.patch(
        f"/templates/{template['id']}",
        json={"name": "Push B", "exercises": [{"exercise_id": dips}]},
    )

    assert response.status_code == 200
    assert response.json()["name"] == "Push B"
    assert [e["name"] for e in response.json()["exercises"]] == ["Chest Dip"]


def test_template_validation(make_client: MakeClient) -> None:
    client = make_client("ana@example.com")
    bench = exercise_id(client, "Barbell Bench Press")

    bad_range = {"name": "X", "exercises": [
        {"exercise_id": bench, "target_rep_min": 12, "target_rep_max": 5}]}  # fmt: skip
    assert client.post("/templates", json=bad_range).status_code == 422

    unknown = {"name": "X", "exercises": [{"exercise_id": 999999}]}
    assert client.post("/templates", json=unknown).status_code == 422


def test_delete_template_keeps_workouts(make_client: MakeClient) -> None:
    client = make_client("ana@example.com")
    template = client.post("/templates", json=push_day(client)).json()
    workout = client.post("/workouts", json={"template_id": template["id"]}).json()

    assert client.delete(f"/templates/{template['id']}").status_code == 204

    assert client.get("/templates").json() == []
    assert client.get(f"/workouts/{workout['id']}").json()["template_id"] is None


def test_templates_are_private(make_client: MakeClient) -> None:
    ana = make_client("ana@example.com")
    ben = make_client("ben@example.com")
    template = ana.post("/templates", json=push_day(ana)).json()
    path = f"/templates/{template['id']}"

    assert ben.get("/templates").json() == []
    assert ben.get(path).status_code == 404
    assert ben.patch(path, json={"name": "Mine now"}).status_code == 404
    assert ben.delete(path).status_code == 404
    assert ben.post("/workouts", json={"template_id": template["id"]}).status_code == 404
    assert ana.get(path).json()["name"] == "Push day"


def test_cannot_use_someone_elses_custom_exercise(make_client: MakeClient) -> None:
    ana = make_client("ana@example.com")
    ben = make_client("ben@example.com")
    secret = ana.post(
        "/exercises", json={"name": "Ana Lift", "muscle_group": "core", "equipment": "other"}
    ).json()

    body = {"name": "Sneaky", "exercises": [{"exercise_id": secret["id"]}]}
    assert ben.post("/templates", json=body).status_code == 422
