"""Register, log in, log out, and the `current_user` dependency that protects every other route."""

import re
from datetime import UTC, datetime, timedelta
from typing import Annotated

import psycopg
from fastapi import APIRouter, Cookie, Depends, HTTPException, Response, status
from pydantic import BaseModel, Field, field_validator

from app.config import get_settings
from app.db import get_db
from app.security import (
    DUMMY_PASSWORD_HASH,
    hash_password,
    hash_token,
    new_session_token,
    verify_password,
)

router = APIRouter(prefix="/auth", tags=["auth"])

SESSION_COOKIE = "repwise_session"

# Deliberately simple: something@something.something, no spaces. Real proof of an email
# address needs a confirmation email, which is out of scope for version 1.
EMAIL_PATTERN = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")

Db = Annotated[psycopg.Connection, Depends(get_db)]


def normalize_email(value: str) -> str:
    email = value.strip().lower()
    if len(email) > 254 or not EMAIL_PATTERN.match(email):
        raise ValueError("enter a valid email address")
    return email


class RegisterRequest(BaseModel):
    email: str
    password: str = Field(min_length=8, max_length=128)
    display_name: str = Field(min_length=1, max_length=50)

    _email = field_validator("email")(normalize_email)

    @field_validator("display_name")
    @classmethod
    def strip_name(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("enter a name")
        return value


class LoginRequest(BaseModel):
    email: str
    password: str = Field(max_length=128)

    @field_validator("email")
    @classmethod
    def lower_email(cls, value: str) -> str:
        return value.strip().lower()


class User(BaseModel):
    id: int
    email: str
    display_name: str
    units: str
    timezone: str
    goal: str


def start_session(db: psycopg.Connection, response: Response, user_id: int) -> None:
    """Create a session row and send its token to the browser as an httpOnly cookie."""
    settings = get_settings()
    token = new_session_token()
    expires_at = datetime.now(UTC) + timedelta(days=settings.session_days)
    db.execute(
        "INSERT INTO sessions (user_id, token_hash, expires_at) VALUES (%s, %s, %s)",
        (user_id, hash_token(token), expires_at),
    )
    response.set_cookie(
        SESSION_COOKIE,
        token,
        max_age=settings.session_days * 24 * 60 * 60,
        httponly=True,  # JavaScript can't read it, so an XSS bug can't steal it
        secure=settings.cookie_secure,  # only sent over HTTPS
        samesite="lax",  # not sent on cross-site form posts, which blocks CSRF
        path="/",
    )


@router.post("/register", status_code=status.HTTP_201_CREATED)
def register(body: RegisterRequest, response: Response, db: Db) -> User:
    existing = db.execute("SELECT 1 FROM users WHERE lower(email) = %s", (body.email,)).fetchone()
    if existing:
        raise HTTPException(status.HTTP_409_CONFLICT, "An account with this email already exists")

    user = db.execute(
        "INSERT INTO users (email, password_hash, display_name) VALUES (%s, %s, %s) "
        "RETURNING id, email, display_name, units, timezone, goal",
        (body.email, hash_password(body.password), body.display_name),
    ).fetchone()
    start_session(db, response, user["id"])
    return User(**user)


@router.post("/login")
def login(body: LoginRequest, response: Response, db: Db) -> User:
    row = db.execute(
        "SELECT id, email, display_name, units, timezone, goal, password_hash "
        "FROM users WHERE lower(email) = %s",
        (body.email,),
    ).fetchone()
    # Always run one hash check, even for unknown emails, so both cases take the same time.
    stored_hash = row["password_hash"] if row else DUMMY_PASSWORD_HASH
    if not verify_password(body.password, stored_hash) or row is None:
        # Same message for both cases, so the response doesn't reveal which emails exist.
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Wrong email or password")

    start_session(db, response, row["id"])
    del row["password_hash"]
    return User(**row)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(
    response: Response,
    db: Db,
    repwise_session: Annotated[str | None, Cookie()] = None,
) -> None:
    if repwise_session:
        db.execute("DELETE FROM sessions WHERE token_hash = %s", (hash_token(repwise_session),))
    response.delete_cookie(SESSION_COOKIE, path="/")


def current_user(
    db: Db,
    repwise_session: Annotated[str | None, Cookie()] = None,
) -> User:
    """Dependency for protected routes: returns the signed-in user or responds 401."""
    if not repwise_session:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Not signed in")
    row = db.execute(
        "SELECT u.id, u.email, u.display_name, u.units, u.timezone, u.goal "
        "FROM sessions s JOIN users u ON u.id = s.user_id "
        "WHERE s.token_hash = %s AND s.expires_at > now()",
        (hash_token(repwise_session),),
    ).fetchone()
    if row is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Session expired, please sign in again")
    return User(**row)


CurrentUser = Annotated[User, Depends(current_user)]
