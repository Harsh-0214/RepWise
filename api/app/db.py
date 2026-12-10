"""Database access. We write SQL by hand and run it through psycopg (no ORM)."""

from collections.abc import Iterator

import psycopg
from psycopg.rows import dict_row

from app.config import get_settings


def connect() -> psycopg.Connection:
    """Open a connection. Rows come back as dicts, e.g. {"id": 1, "email": "..."}."""
    return psycopg.connect(get_settings().database_url, row_factory=dict_row)


def get_db() -> Iterator[psycopg.Connection]:
    """FastAPI dependency: one connection per request, committed on success, always closed.

    Always pass values as query parameters (cur.execute("... WHERE id = %s", (user_id,)))
    and never build SQL with f-strings, so user input can't inject SQL.
    """
    with connect() as conn:
        yield conn
