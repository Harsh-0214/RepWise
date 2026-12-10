from pathlib import Path

import psycopg
from psycopg.rows import dict_row

from app.migrate import apply_migrations, pending_migrations


def test_pending_migrations_returns_unapplied_files_in_order() -> None:
    files = ["0002_b.sql", "0001_a.sql", "0003_c.sql"]

    assert pending_migrations(files, applied={"0001_a.sql"}) == ["0002_b.sql", "0003_c.sql"]


def test_pending_migrations_is_empty_when_all_applied() -> None:
    assert pending_migrations(["0001_a.sql"], applied={"0001_a.sql"}) == []


def test_apply_migrations_runs_each_file_once(db_conn: psycopg.Connection, tmp_path: Path) -> None:
    (tmp_path / "0001_create_things.sql").write_text("CREATE TABLE things (id SERIAL PRIMARY KEY);")
    (tmp_path / "0002_add_name.sql").write_text("ALTER TABLE things ADD COLUMN name TEXT;")

    first_run = apply_migrations(db_conn, tmp_path)
    second_run = apply_migrations(db_conn, tmp_path)

    assert first_run == ["0001_create_things.sql", "0002_add_name.sql"]
    assert second_run == []
    db_conn.execute("INSERT INTO things (name) VALUES ('bench')")  # the column exists


def test_failed_migration_is_rolled_back(db_conn: psycopg.Connection, tmp_path: Path) -> None:
    (tmp_path / "0001_broken.sql").write_text(
        "CREATE TABLE half_done (id INT); SELECT * FROM table_that_does_not_exist;"
    )

    try:
        apply_migrations(db_conn, tmp_path)
    except psycopg.errors.UndefinedTable:
        pass
    db_conn.rollback()

    tables = db_conn.execute(
        "SELECT table_name FROM information_schema.tables WHERE table_schema = 'test_schema'"
    ).fetchall()
    assert ("half_done",) not in tables
    assert db_conn.execute("SELECT count(*) FROM schema_migrations").fetchone() == (0,)


def test_second_run_works_on_a_dict_row_connection(
    db_conn: psycopg.Connection, tmp_path: Path
) -> None:
    # The real runner opens its connection with dict rows (app.db.connect). A second start of
    # the API, with migrations already recorded, must still work.
    (tmp_path / "0001_create_things.sql").write_text("CREATE TABLE things (id SERIAL PRIMARY KEY);")
    apply_migrations(db_conn, tmp_path)
    db_conn.row_factory = dict_row

    assert apply_migrations(db_conn, tmp_path) == []
