"""Workouts (one gym session each) and the sets logged in them."""

from datetime import date, datetime
from typing import Annotated
from uuid import UUID

import psycopg
from fastapi import APIRouter, HTTPException, Query, Response, status
from pydantic import BaseModel, Field

from app.auth import CurrentUser, Db
from app.routers.templates import TemplateExercise, check_exercises_visible, load_template

router = APIRouter(prefix="/workouts", tags=["workouts"])
sets_router = APIRouter(prefix="/sets", tags=["workouts"])


class WorkoutSet(BaseModel):
    id: int
    exercise_id: int
    exercise_name: str
    muscle_group: str
    set_number: int
    weight_kg: float
    reps: int
    rpe: float | None
    is_warmup: bool
    completed_at: datetime
    client_id: UUID | None = None


class Workout(BaseModel):
    id: int
    template_id: int | None
    template_name: str | None
    started_at: datetime
    ended_at: datetime | None
    notes: str
    sets: list[WorkoutSet]
    # The template's exercises and targets, so the app can show what's planned before any
    # set is logged. Empty for a workout started from scratch.
    planned: list[TemplateExercise]


class WorkoutSummary(BaseModel):
    id: int
    template_name: str | None
    started_at: datetime
    ended_at: datetime | None
    set_count: int
    exercise_names: list[str]
    volume_kg: float  # sum of weight x reps over working (non-warm-up) sets


class StartWorkoutRequest(BaseModel):
    template_id: int | None = None
    notes: str = Field(default="", max_length=2000)


class UpdateWorkoutRequest(BaseModel):
    notes: str | None = Field(default=None, max_length=2000)
    finished: bool | None = None


class LogSetRequest(BaseModel):
    exercise_id: int
    weight_kg: float = Field(ge=0, le=1000)
    reps: int = Field(ge=0, le=1000)
    rpe: float | None = Field(default=None, ge=1, le=10)
    is_warmup: bool = False
    # Sent by the app so a retried request can't save the same set twice (offline logging).
    client_id: UUID | None = None
    # When the set was really done. A set queued offline is sent later, so the server's clock
    # would be wrong. Future times are clamped to now.
    completed_at: datetime | None = None


class UpdateSetRequest(BaseModel):
    weight_kg: float | None = Field(default=None, ge=0, le=1000)
    reps: int | None = Field(default=None, ge=0, le=1000)
    rpe: float | None = Field(default=None, ge=1, le=10)
    is_warmup: bool | None = None


SET_SELECT = """
    SELECT s.id, s.exercise_id, e.name AS exercise_name, e.muscle_group, s.set_number,
           s.weight_kg, s.reps, s.rpe, s.is_warmup, s.completed_at, s.client_id
    FROM workout_sets s JOIN exercises e ON e.id = s.exercise_id
"""


def load_workout(db: psycopg.Connection, user_id: int, workout_id: int) -> Workout:
    row = db.execute(
        """
        SELECT w.id, w.template_id, t.name AS template_name, w.started_at, w.ended_at, w.notes
        FROM workouts w LEFT JOIN workout_templates t ON t.id = w.template_id
        WHERE w.id = %s AND w.user_id = %s
        """,
        (workout_id, user_id),
    ).fetchone()
    if row is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Workout not found")
    sets = db.execute(
        SET_SELECT + " WHERE s.workout_id = %s ORDER BY s.completed_at, s.id", (workout_id,)
    ).fetchall()
    planned = load_template(db, user_id, row["template_id"]).exercises if row["template_id"] else []
    return Workout(**row, sets=[WorkoutSet(**s) for s in sets], planned=planned)


def load_set(db: psycopg.Connection, user_id: int, set_id: int) -> WorkoutSet:
    row = db.execute(
        SET_SELECT + " JOIN workouts w ON w.id = s.workout_id WHERE s.id = %s AND w.user_id = %s",
        (set_id, user_id),
    ).fetchone()
    if row is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Set not found")
    return WorkoutSet(**row)


@router.post("", status_code=status.HTTP_201_CREATED)
def start_workout(body: StartWorkoutRequest, user: CurrentUser, db: Db) -> Workout:
    unfinished = db.execute(
        "SELECT id FROM workouts WHERE user_id = %s AND ended_at IS NULL", (user.id,)
    ).fetchone()
    if unfinished:
        raise HTTPException(status.HTTP_409_CONFLICT, "Finish your current workout first")
    if body.template_id is not None:
        load_template(db, user.id, body.template_id)  # 404 unless it's the user's
    row = db.execute(
        "INSERT INTO workouts (user_id, template_id, notes) VALUES (%s, %s, %s) RETURNING id",
        (user.id, body.template_id, body.notes),
    ).fetchone()
    return load_workout(db, user.id, row["id"])


@router.get("/active")
def get_active_workout(user: CurrentUser, db: Db) -> Workout | None:
    """The workout in progress, or null if there isn't one."""
    row = db.execute(
        "SELECT id FROM workouts WHERE user_id = %s AND ended_at IS NULL "
        "ORDER BY started_at DESC LIMIT 1",
        (user.id,),
    ).fetchone()
    return load_workout(db, user.id, row["id"]) if row else None


@router.get("")
def list_workouts(
    user: CurrentUser,
    db: Db,
    from_date: Annotated[date | None, Query(alias="from")] = None,
    to_date: Annotated[date | None, Query(alias="to")] = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> list[WorkoutSummary]:
    """Finished workouts, newest first. from/to are calendar dates in the user's time zone."""
    rows = db.execute(
        """
        SELECT w.id, t.name AS template_name, w.started_at, w.ended_at,
               count(s.id) AS set_count,
               coalesce(array_agg(DISTINCT e.name) FILTER (WHERE e.name IS NOT NULL), '{}')
                   AS exercise_names,
               coalesce(sum(s.weight_kg * s.reps) FILTER (WHERE NOT s.is_warmup), 0)
                   AS volume_kg
        FROM workouts w
        LEFT JOIN workout_templates t ON t.id = w.template_id
        LEFT JOIN workout_sets s ON s.workout_id = w.id
        LEFT JOIN exercises e ON e.id = s.exercise_id
        WHERE w.user_id = %s
          AND w.ended_at IS NOT NULL
          AND (%s::date IS NULL OR (w.started_at AT TIME ZONE %s)::date >= %s)
          AND (%s::date IS NULL OR (w.started_at AT TIME ZONE %s)::date <= %s)
        GROUP BY w.id, t.name
        ORDER BY w.started_at DESC
        LIMIT %s OFFSET %s
        """,
        (
            user.id,
            from_date,
            user.timezone,
            from_date,
            to_date,
            user.timezone,
            to_date,
            limit,
            offset,
        ),  # fmt: skip
    ).fetchall()
    return [WorkoutSummary(**row) for row in rows]


@router.get("/{workout_id}")
def get_workout(workout_id: int, user: CurrentUser, db: Db) -> Workout:
    return load_workout(db, user.id, workout_id)


@router.patch("/{workout_id}")
def update_workout(
    workout_id: int, body: UpdateWorkoutRequest, user: CurrentUser, db: Db
) -> Workout:
    load_workout(db, user.id, workout_id)  # 404 unless it's the user's
    db.execute(
        """
        UPDATE workouts SET
            notes      = COALESCE(%s, notes),
            -- finished=true stamps the end time once; finished=false reopens the workout.
            ended_at   = CASE WHEN %s IS TRUE THEN COALESCE(ended_at, now())
                              WHEN %s IS FALSE THEN NULL
                              ELSE ended_at END,
            updated_at = now()
        WHERE id = %s AND user_id = %s
        """,
        (body.notes, body.finished, body.finished, workout_id, user.id),
    )
    return load_workout(db, user.id, workout_id)


@router.delete("/{workout_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_workout(workout_id: int, user: CurrentUser, db: Db) -> None:
    deleted = db.execute(
        "DELETE FROM workouts WHERE id = %s AND user_id = %s RETURNING id", (workout_id, user.id)
    ).fetchone()
    if deleted is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Workout not found")


@router.post("/{workout_id}/sets", status_code=status.HTTP_201_CREATED)
def log_set(
    workout_id: int, body: LogSetRequest, response: Response, user: CurrentUser, db: Db
) -> WorkoutSet:
    """Log a set. Sending the same client_id again returns the set already saved (200)
    instead of saving a copy, which is what makes offline retries safe."""
    load_workout(db, user.id, workout_id)  # 404 unless it's the user's
    check_exercises_visible(db, user.id, [body.exercise_id])
    # set_number counts sets of this exercise within this workout: 1, 2, 3...
    row = db.execute(
        """
        INSERT INTO workout_sets (workout_id, exercise_id, set_number, weight_kg, reps, rpe,
                                  is_warmup, client_id, completed_at)
        VALUES (%s, %s,
                (SELECT coalesce(max(set_number), 0) + 1 FROM workout_sets
                 WHERE workout_id = %s AND exercise_id = %s),
                %s, %s, %s, %s, %s, LEAST(coalesce(%s, now()), now()))
        ON CONFLICT (workout_id, client_id) DO NOTHING
        RETURNING id
        """,
        (
            workout_id,
            body.exercise_id,
            workout_id,
            body.exercise_id,
            body.weight_kg,
            body.reps,
            body.rpe,
            body.is_warmup,
            body.client_id,
            body.completed_at,
        ),  # fmt: skip
    ).fetchone()
    if row is None:  # this client_id was already saved: a retry
        row = db.execute(
            "SELECT id FROM workout_sets WHERE workout_id = %s AND client_id = %s",
            (workout_id, body.client_id),
        ).fetchone()
        response.status_code = status.HTTP_200_OK
    return load_set(db, user.id, row["id"])


@sets_router.patch("/{set_id}")
def update_set(set_id: int, body: UpdateSetRequest, user: CurrentUser, db: Db) -> WorkoutSet:
    load_set(db, user.id, set_id)  # 404 unless it's the user's
    db.execute(
        """
        UPDATE workout_sets SET
            weight_kg  = COALESCE(%s, weight_kg),
            reps       = COALESCE(%s, reps),
            rpe        = COALESCE(%s, rpe),
            is_warmup  = COALESCE(%s, is_warmup),
            updated_at = now()
        WHERE id = %s
        """,
        (body.weight_kg, body.reps, body.rpe, body.is_warmup, set_id),
    )
    return load_set(db, user.id, set_id)


@sets_router.delete("/{set_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_set(set_id: int, user: CurrentUser, db: Db) -> None:
    load_set(db, user.id, set_id)  # 404 unless it's the user's
    db.execute("DELETE FROM workout_sets WHERE id = %s", (set_id,))
