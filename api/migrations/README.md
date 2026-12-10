# Migrations

One `.sql` file per schema change, applied in name order by `python -m app.migrate`.

- Name files `NNNN_what_it_does.sql`, e.g. `0001_create_users.sql`.
- Never edit a file that has already been applied anywhere. Add a new one instead.
- Keep changes additive (add tables and columns, do not drop data), per CLAUDE.md.
