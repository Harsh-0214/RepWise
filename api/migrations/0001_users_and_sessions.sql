-- Accounts and sign-in sessions.

CREATE TABLE users (
    id            BIGSERIAL PRIMARY KEY,
    email         TEXT        NOT NULL,
    password_hash TEXT        NOT NULL,
    display_name  TEXT        NOT NULL,
    units         TEXT        NOT NULL DEFAULT 'kg' CHECK (units IN ('kg', 'lb')),
    timezone      TEXT        NOT NULL DEFAULT 'UTC',
    goal          TEXT        NOT NULL DEFAULT 'general'
                  CHECK (goal IN ('strength', 'muscle', 'fat_loss', 'general')),
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Emails are unique regardless of letter case (Bob@x.com and bob@x.com are the same person).
CREATE UNIQUE INDEX users_email_lower_key ON users (lower(email));

-- One row per signed-in browser. The cookie holds a random token; we store only its SHA-256
-- hash, so a leaked database can't be used to sign in as anyone.
CREATE TABLE sessions (
    id         BIGSERIAL PRIMARY KEY,
    user_id    BIGINT      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    token_hash TEXT        NOT NULL UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX sessions_user_id_idx ON sessions (user_id);
