"""A small migration runner for plain .sql files.

Each file in api/migrations/ is one schema change, named with a number so they sort in order,
e.g. 0001_create_users.sql. The runner records applied files in the schema_migrations table
and applies only new ones, each inside its own transaction (all or nothing).

Run it with:  python -m app.migrate
"""

from pathlib import Path

import psycopg
from psycopg.rows import tuple_row

from app.db import connect

MIGRATIONS_DIR = Path(__file__).resolve().parent.parent / "migrations"


def pending_migrations(all_files: list[str], applied: set[str]) -> list[str]:
    """Return migration file names not applied yet, in the order they must run."""
    return sorted(name for name in all_files if name not in applied)


def apply_migrations(conn: psycopg.Connection, migrations_dir: Path = MIGRATIONS_DIR) -> list[str]:
    """Apply every pending migration and return the names of the ones applied."""
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS schema_migrations (
            version    TEXT PRIMARY KEY,
            applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )
        """
    )
    conn.commit()

    # tuple_row: read plain tuples whatever row format the connection was opened with.
    with conn.cursor(row_factory=tuple_row) as cur:
        applied = {row[0] for row in cur.execute("SELECT version FROM schema_migrations")}
    # End the read's transaction, so each migration below runs in a real transaction of its
    # own (inside an open one, psycopg would use a savepoint and nothing would be committed yet).
    conn.commit()
    files = [path.name for path in migrations_dir.glob("*.sql")]
    to_apply = pending_migrations(files, applied)

    for name in to_apply:
        sql = (migrations_dir / name).read_text()
        with conn.transaction():
            conn.execute(sql)
            conn.execute("INSERT INTO schema_migrations (version) VALUES (%s)", (name,))
        print(f"applied {name}")

    return to_apply


def main() -> None:
    with connect() as conn:
        applied = apply_migrations(conn)
    if not applied:
        print("database is up to date")


if __name__ == "__main__":
    main()
