"""The signed-in user's own account: read, update, export everything, delete everything."""

from typing import Literal

from fastapi import APIRouter, HTTPException, Response, status
from pydantic import BaseModel, Field

from app.auth import SESSION_COOKIE, CurrentUser, Db, User
from app.security import verify_password

router = APIRouter(prefix="/me", tags=["account"])


class UpdateMeRequest(BaseModel):
    """Every field is optional: send only what changes."""

    display_name: str | None = Field(default=None, min_length=1, max_length=50)
    units: Literal["kg", "lb"] | None = None
    timezone: str | None = Field(default=None, max_length=64)
    goal: Literal["strength", "muscle", "fat_loss", "general"] | None = None


class DeleteMeRequest(BaseModel):
    password: str = Field(max_length=128)


@router.get("")
def get_me(user: CurrentUser) -> User:
    return user


@router.patch("")
def update_me(body: UpdateMeRequest, user: CurrentUser, db: Db) -> User:
    if body.timezone is not None:
        # Postgres already knows every IANA time zone name, so ask it instead of adding a library.
        known = db.execute(
            "SELECT 1 FROM pg_timezone_names WHERE name = %s", (body.timezone,)
        ).fetchone()
        if not known:
            raise HTTPException(
                status.HTTP_422_UNPROCESSABLE_CONTENT, "timezone: unknown time zone"
            )

    # COALESCE(new, old) keeps the old value for any field that wasn't sent.
    row = db.execute(
        """
        UPDATE users SET
            display_name = COALESCE(%s, display_name),
            units        = COALESCE(%s, units),
            timezone     = COALESCE(%s, timezone),
            goal         = COALESCE(%s, goal),
            updated_at   = now()
        WHERE id = %s
        RETURNING id, email, display_name, units, timezone, goal
        """,
        (
            body.display_name.strip() if body.display_name else None,
            body.units,
            body.timezone,
            body.goal,
            user.id,
        ),
    ).fetchone()
    return User(**row)


@router.get("/export")
def export_my_data(user: CurrentUser, db: Db) -> dict:
    """Everything stored about the user, as one JSON document they can download."""
    custom_exercises = db.execute(
        "SELECT id, name, muscle_group, equipment, created_at FROM exercises "
        "WHERE owner_user_id = %s ORDER BY id",
        (user.id,),
    ).fetchall()
    templates = db.execute(
        "SELECT t.id, t.name, t.created_at, "
        "  coalesce(json_agg(json_build_object("
        "    'exercise_id', te.exercise_id, 'target_sets', te.target_sets,"
        "    'target_rep_min', te.target_rep_min, 'target_rep_max', te.target_rep_max)"
        "    ORDER BY te.position) FILTER (WHERE te.id IS NOT NULL), '[]') AS exercises "
        "FROM workout_templates t LEFT JOIN template_exercises te ON te.template_id = t.id "
        "WHERE t.user_id = %s GROUP BY t.id ORDER BY t.id",
        (user.id,),
    ).fetchall()
    workouts = db.execute(
        "SELECT w.id, w.template_id, w.started_at, w.ended_at, w.notes, "
        "  coalesce(json_agg(json_build_object("
        "    'exercise', e.name, 'set_number', s.set_number, 'weight_kg', s.weight_kg,"
        "    'reps', s.reps, 'rpe', s.rpe, 'is_warmup', s.is_warmup,"
        "    'completed_at', s.completed_at) ORDER BY s.completed_at)"
        "    FILTER (WHERE s.id IS NOT NULL), '[]') AS sets "
        "FROM workouts w LEFT JOIN workout_sets s ON s.workout_id = w.id "
        "LEFT JOIN exercises e ON e.id = s.exercise_id "
        "WHERE w.user_id = %s GROUP BY w.id ORDER BY w.started_at",
        (user.id,),
    ).fetchall()
    body_metrics = db.execute(
        # ::float8 so the numbers export as JSON numbers, not strings.
        "SELECT date, weight_kg::float8, sleep_hours::float8, water_ml, waist_cm::float8, "
        "chest_cm::float8, hips_cm::float8, arm_cm::float8, thigh_cm::float8 "
        "FROM body_metrics WHERE user_id = %s ORDER BY date",
        (user.id,),
    ).fetchall()
    coach_reports = db.execute(
        "SELECT week_start, created_at, source, model, tokens_used, input_summary, output "
        "FROM coach_reports WHERE user_id = %s ORDER BY created_at",
        (user.id,),
    ).fetchall()
    return {
        "account": user.model_dump(),
        "body_metrics": body_metrics,
        "coach_reports": coach_reports,
        "custom_exercises": custom_exercises,
        "templates": templates,
        "workouts": workouts,
    }


@router.delete("", status_code=status.HTTP_204_NO_CONTENT)
def delete_me(body: DeleteMeRequest, response: Response, user: CurrentUser, db: Db) -> None:
    """Delete the account and, through ON DELETE CASCADE, every row that belongs to it."""
    row = db.execute("SELECT password_hash FROM users WHERE id = %s", (user.id,)).fetchone()
    if not verify_password(body.password, row["password_hash"]):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Wrong password")
    db.execute("DELETE FROM users WHERE id = %s", (user.id,))
    response.delete_cookie(SESSION_COOKIE, path="/")
