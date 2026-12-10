"""App settings, read from environment variables so no secrets live in code."""

import os
from dataclasses import dataclass


@dataclass(frozen=True)
class Settings:
    database_url: str
    cors_origins: list[str]
    # Secure cookies are only sent over HTTPS. Keep this on in production; local dev over
    # plain http can turn it off with COOKIE_SECURE=false.
    cookie_secure: bool
    session_days: int
    # The AI coach. With no key the coach still works, using the rule engine only.
    anthropic_api_key: str
    coach_model: str
    coach_daily_limit: int


def get_settings() -> Settings:
    return Settings(
        database_url=os.getenv(
            "DATABASE_URL",
            "postgresql://repwise:repwise@localhost:5432/repwise",
        ),
        # Comma-separated list of frontend URLs allowed to call the API from a browser.
        cors_origins=[
            origin.strip()
            for origin in os.getenv("CORS_ORIGINS", "http://localhost:3000").split(",")
            if origin.strip()
        ],
        cookie_secure=os.getenv("COOKIE_SECURE", "true").lower() != "false",
        session_days=int(os.getenv("SESSION_DAYS", "30")),
        anthropic_api_key=os.getenv("ANTHROPIC_API_KEY", ""),
        coach_model=os.getenv("COACH_MODEL", "claude-opus-5-5"),
        coach_daily_limit=int(os.getenv("COACH_DAILY_LIMIT", "5")),
    )
