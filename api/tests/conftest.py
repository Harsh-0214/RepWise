"""Shared test fixtures."""

import os
from collections.abc import Iterator

import psycopg
import pytest

from app.config import get_settings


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

    conn.execute("DROP SCHEMA IF EXISTS test_schema CASCADE")
    conn.execute("CREATE SCHEMA test_schema")
    conn.execute("SET search_path TO test_schema")
    conn.commit()
    try:
        yield conn
    finally:
        conn.rollback()
        conn.execute("DROP SCHEMA test_schema CASCADE")
        conn.commit()
        conn.close()
