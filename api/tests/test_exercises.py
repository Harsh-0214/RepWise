from collections.abc import Callable

from fastapi.testclient import TestClient

MakeClient = Callable[..., TestClient]


def test_library_is_seeded(make_client: MakeClient) -> None:
    exercises = make_client("ana@example.com").get("/exercises").json()

    assert len(exercises) >= 100
    names = {e["name"] for e in exercises}
    assert {"Back Squat", "Barbell Bench Press", "Deadlift", "Overhead Press"} <= names
    assert not any(e["is_custom"] for e in exercises)


def test_search_and_filter(make_client: MakeClient) -> None:
    client = make_client("ana@example.com")

    by_name = client.get("/exercises", params={"q": "BENCH"}).json()
    assert by_name and all("bench" in e["name"].lower() for e in by_name)

    by_muscle = client.get("/exercises", params={"muscle": "calves"}).json()
    assert by_muscle and all(e["muscle_group"] == "calves" for e in by_muscle)

    assert client.get("/exercises", params={"muscle": "wings"}).status_code == 422


def test_search_text_is_not_sql(make_client: MakeClient) -> None:
    client = make_client("ana@example.com")

    response = client.get("/exercises", params={"q": "'; DROP TABLE exercises; --"})

    assert response.status_code == 200
    assert response.json() == []
    assert len(client.get("/exercises").json()) >= 100  # table still there


def test_pagination(make_client: MakeClient) -> None:
    client = make_client("ana@example.com")

    first = client.get("/exercises", params={"limit": 5}).json()
    second = client.get("/exercises", params={"limit": 5, "offset": 5}).json()

    assert len(first) == len(second) == 5
    assert {e["id"] for e in first}.isdisjoint({e["id"] for e in second})


def test_create_custom_exercise(make_client: MakeClient) -> None:
    client = make_client("ana@example.com")

    response = client.post(
        "/exercises",
        json={"name": "  Landmine Press ", "muscle_group": "shoulders", "equipment": "barbell"},
    )

    assert response.status_code == 201
    assert response.json()["name"] == "Landmine Press"
    assert response.json()["is_custom"] is True
    assert "Landmine Press" in {e["name"] for e in client.get("/exercises").json()}


def test_custom_exercise_name_must_be_new(make_client: MakeClient) -> None:
    client = make_client("ana@example.com")
    body = {"name": "back squat", "muscle_group": "quads", "equipment": "barbell"}

    assert client.post("/exercises", json=body).status_code == 409  # clashes with built-in

    body["name"] = "Zercher Squat"
    assert client.post("/exercises", json=body).status_code == 201
    assert client.post("/exercises", json=body).status_code == 409


def test_users_cannot_see_each_others_custom_exercises(make_client: MakeClient) -> None:
    ana = make_client("ana@example.com")
    ben = make_client("ben@example.com")
    body = {"name": "Secret Lift", "muscle_group": "core", "equipment": "other"}
    ana.post("/exercises", json=body)

    assert "Secret Lift" not in {e["name"] for e in ben.get("/exercises").json()}
    # Ben can make his own with the same name, it's a separate exercise.
    assert ben.post("/exercises", json=body).status_code == 201


def test_exercises_need_sign_in(make_client: MakeClient) -> None:
    client = make_client()

    assert client.get("/exercises").status_code == 401
    body = {"name": "X", "muscle_group": "core", "equipment": "other"}
    assert client.post("/exercises", json=body).status_code == 401
