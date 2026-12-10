-- Daily health log: one row per user per day. Every measurement is optional, so a day can
-- hold just a bodyweight, or just sleep. Weights in kg and lengths in cm, like the rest of
-- the database; the app converts for display.

CREATE TABLE body_metrics (
    id            BIGSERIAL PRIMARY KEY,
    user_id       BIGINT       NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    date          DATE         NOT NULL,
    weight_kg     NUMERIC(5, 2) CHECK (weight_kg BETWEEN 20 AND 400),
    sleep_hours   NUMERIC(3, 1) CHECK (sleep_hours BETWEEN 0 AND 24),
    water_ml      INT           CHECK (water_ml BETWEEN 0 AND 20000),
    waist_cm      NUMERIC(5, 1) CHECK (waist_cm BETWEEN 10 AND 300),
    chest_cm      NUMERIC(5, 1) CHECK (chest_cm BETWEEN 10 AND 300),
    hips_cm       NUMERIC(5, 1) CHECK (hips_cm BETWEEN 10 AND 300),
    arm_cm        NUMERIC(5, 1) CHECK (arm_cm BETWEEN 10 AND 300),
    thigh_cm      NUMERIC(5, 1) CHECK (thigh_cm BETWEEN 10 AND 300),
    created_at    TIMESTAMPTZ   NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ   NOT NULL DEFAULT now(),
    -- One entry per day; saving the same day again updates it (see PUT /metrics/{date}).
    -- The unique constraint also serves as the index for "this user's entries by date".
    UNIQUE (user_id, date)
);
