"""Shared test fixtures."""

import os
from collections.abc import Callable, Iterator

import psycopg
import pytest
from fastapi.testclient import TestClient
from psycopg.rows import dict_row

from app.config import get_settings
from app.db import get_db
from app.main import app
from app.migrate import apply_migrations

TEST_SCHEMA = "test_schema"


@pytest.fixture
def db_conn() -> Iterator[psycopg.Connection]:
    """A connection to the test database, inside a throwaway schema that is dropped afterwards.

    Locally this needs Postgres running (docker compose up db). If it isn't, tests that use
    this fixture are skipped; in CI (where CI=true) they fail instead, so nothing is hidden.
    """
    try:
        conn = psycopg.connect(get_settings().database_url, autocommit=False)
    except psycopg.OperationalError:
        if os.getenv("CI"):
            raise
        pytest.skip("Postgres is not running (start it with: docker compose up db)")

    conn.execute(f"DROP SCHEMA IF EXISTS {TEST_SCHEMA} CASCADE")  # constant, not user input
    conn.execute(f"CREATE SCHEMA {TEST_SCHEMA}")
    conn.execute(f"SET search_path TO {TEST_SCHEMA}")
    conn.commit()
    try:
        yield conn
    finally:
        conn.rollback()
        conn.execute(f"DROP SCHEMA {TEST_SCHEMA} CASCADE")
        conn.commit()
        conn.close()


@pytest.fixture
def api_db(db_conn: psycopg.Connection) -> Iterator[psycopg.Connection]:
    """Migrate the test schema and point the API at it for the length of one test."""
    apply_migrations(db_conn)

    def test_get_db() -> Iterator[psycopg.Connection]:
        with psycopg.connect(
            get_settings().database_url,
            row_factory=dict_row,
            options=f"-c search_path={TEST_SCHEMA}",
        ) as conn:
            yield conn

    app.dependency_overrides[get_db] = test_get_db
    yield db_conn
    app.dependency_overrides.clear()


@pytest.fixture
def make_client(api_db: psycopg.Connection) -> Callable[..., TestClient]:
    """Returns a function that makes a fresh client (its own cookie jar = its own browser).

    make_client() is signed out. make_client("a@x.com") registers that user and stays signed in.
    https://testserver because the session cookie is Secure and only travels over HTTPS.
    """

    def _make(email: str | None = None, password: str = "correct-horse") -> TestClient:
        client = TestClient(app, base_url="https://testserver")
        if email:
            response = client.post(
                "/auth/register",
                json={"email": email, "password": password, "display_name": email.split("@")[0]},
            )
            assert response.status_code == 201, response.text
        return client

    return _make


def exercise_id(client: TestClient, name: str) -> int:
    """Look up a built-in exercise's id by its exact name."""
    matches = client.get("/exercises", params={"q": name}).json()
    return next(e["id"] for e in matches if e["name"] == name)
