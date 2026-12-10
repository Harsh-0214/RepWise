-- AI coach reports. We keep what the model saw (input_summary) and what we showed
-- (output), so a report can be debugged and the coach can be evaluated later.
-- source = 'ai' when the model's report passed validation, 'rules' for the fallback.

CREATE TABLE coach_reports (
    id            BIGSERIAL PRIMARY KEY,
    user_id       BIGINT      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    week_start    DATE        NOT NULL,
    -- sha256 of the input summary: the same week and the same data reuse the saved report.
    input_hash    TEXT        NOT NULL,
    input_summary JSONB       NOT NULL,
    output        JSONB       NOT NULL,
    source        TEXT        NOT NULL CHECK (source IN ('ai', 'rules')),
    model         TEXT,
    tokens_used   INT         NOT NULL DEFAULT 0 CHECK (tokens_used >= 0),
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Serves the cache lookup, the daily rate limit count and the "past reports" list.
CREATE INDEX coach_reports_user_created_idx ON coach_reports (user_id, created_at);
