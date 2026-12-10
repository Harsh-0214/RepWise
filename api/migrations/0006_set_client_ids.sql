-- Offline logging: the phone gives every set a random id (a UUID) before it is sent.
-- If the network drops and the phone sends the same set again, the database sees the same
-- (workout_id, client_id) and keeps only one copy, so a retry can never double-save a set.
-- Sets logged before this change keep client_id NULL; NULLs never clash with each other.

ALTER TABLE workout_sets ADD COLUMN client_id UUID;
ALTER TABLE workout_sets
    ADD CONSTRAINT workout_sets_workout_client_key UNIQUE (workout_id, client_id);
