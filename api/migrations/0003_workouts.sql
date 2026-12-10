-- Workout templates (a saved plan like "Push day"), workouts (one gym session) and their sets.
-- Weights are always stored in kilograms; the app converts to pounds for display if the user
-- prefers lb, so every calculation works on one unit.

CREATE TABLE workout_templates (
    id         BIGSERIAL PRIMARY KEY,
    user_id    BIGINT      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    name       TEXT        NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX workout_templates_user_id_idx ON workout_templates (user_id);

CREATE TABLE template_exercises (
    id             BIGSERIAL PRIMARY KEY,
    template_id    BIGINT      NOT NULL REFERENCES workout_templates (id) ON DELETE CASCADE,
    exercise_id    BIGINT      NOT NULL REFERENCES exercises (id) ON DELETE CASCADE,
    position       INT         NOT NULL,
    target_sets    INT         NOT NULL CHECK (target_sets BETWEEN 1 AND 20),
    target_rep_min INT         NOT NULL CHECK (target_rep_min BETWEEN 1 AND 100),
    target_rep_max INT         NOT NULL CHECK (target_rep_max BETWEEN 1 AND 100),
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (target_rep_min <= target_rep_max),
    UNIQUE (template_id, position)
);

CREATE TABLE workouts (
    id          BIGSERIAL PRIMARY KEY,
    user_id     BIGINT      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    -- If the template is deleted later, keep the workout and just forget where it came from.
    template_id BIGINT      REFERENCES workout_templates (id) ON DELETE SET NULL,
    started_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    ended_at    TIMESTAMPTZ,
    notes       TEXT        NOT NULL DEFAULT '',
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (ended_at IS NULL OR ended_at >= started_at)
);

-- History pages list a user's workouts newest first; this index serves exactly that query.
CREATE INDEX workouts_user_started_idx ON workouts (user_id, started_at);

CREATE TABLE workout_sets (
    id           BIGSERIAL PRIMARY KEY,
    workout_id   BIGINT        NOT NULL REFERENCES workouts (id) ON DELETE CASCADE,
    exercise_id  BIGINT        NOT NULL REFERENCES exercises (id) ON DELETE CASCADE,
    set_number   INT           NOT NULL,
    weight_kg    NUMERIC(7, 3) NOT NULL CHECK (weight_kg >= 0 AND weight_kg <= 1000),
    reps         INT           NOT NULL CHECK (reps BETWEEN 0 AND 1000),
    rpe          NUMERIC(3, 1) CHECK (rpe BETWEEN 1 AND 10),
    is_warmup    BOOLEAN       NOT NULL DEFAULT false,
    completed_at TIMESTAMPTZ   NOT NULL DEFAULT now(),
    created_at   TIMESTAMPTZ   NOT NULL DEFAULT now(),
    updated_at   TIMESTAMPTZ   NOT NULL DEFAULT now()
);

CREATE INDEX workout_sets_workout_id_idx ON workout_sets (workout_id);
-- Progress charts read one exercise's sets over time.
CREATE INDEX workout_sets_exercise_completed_idx ON workout_sets (exercise_id, completed_at);
