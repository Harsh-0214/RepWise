"""The exercise library: built-in lifts everyone sees, plus each user's own custom ones."""

from datetime import datetime
from typing import Annotated, Literal

import psycopg
from fastapi import APIRouter, HTTPException, Query, status
from pydantic import BaseModel, Field

from app.auth import CurrentUser, Db

router = APIRouter(prefix="/exercises", tags=["exercises"])

MuscleGroup = Literal[
    "chest", "back", "shoulders", "biceps", "triceps", "quads",
    "hamstrings", "glutes", "calves", "core", "forearms", "full_body",
]  # fmt: skip
Equipment = Literal[
    "barbell", "dumbbell", "machine", "cable", "bodyweight", "kettlebell", "band", "other"
]


class Exercise(BaseModel):
    id: int
    name: str
    muscle_group: MuscleGroup
    equipment: Equipment
    is_custom: bool
    created_at: datetime


class CreateExerciseRequest(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    muscle_group: MuscleGroup
    equipment: Equipment


@router.get("")
def list_exercises(
    user: CurrentUser,
    db: Db,
    q: Annotated[str | None, Query(max_length=80, description="Search by name")] = None,
    muscle: MuscleGroup | None = None,
    limit: Annotated[int, Query(ge=1, le=500)] = 200,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> list[Exercise]:
    # "%s IS NULL OR ..." makes each filter optional while keeping one fixed, parameterized query.
    # ILIKE is a case-insensitive match; the user's text is a parameter, never part of the SQL.
    rows = db.execute(
        """
        SELECT id, name, muscle_group, equipment, is_custom, created_at
        FROM exercises
        WHERE (owner_user_id IS NULL OR owner_user_id = %s)
          AND (%s::text IS NULL OR name ILIKE '%%' || %s || '%%')
          AND (%s::text IS NULL OR muscle_group = %s)
        ORDER BY name
        LIMIT %s OFFSET %s
        """,
        (user.id, q, q, muscle, muscle, limit, offset),
    ).fetchall()
    return [Exercise(**row) for row in rows]


@router.post("", status_code=status.HTTP_201_CREATED)
def create_exercise(body: CreateExerciseRequest, user: CurrentUser, db: Db) -> Exercise:
    name = body.name.strip()
    clash = db.execute(
        "SELECT 1 FROM exercises "
        "WHERE lower(name) = lower(%s) AND (owner_user_id IS NULL OR owner_user_id = %s)",
        (name, user.id),
    ).fetchone()
    if clash:
        raise HTTPException(status.HTTP_409_CONFLICT, "An exercise with this name already exists")
    try:
        row = db.execute(
            "INSERT INTO exercises (name, muscle_group, equipment, is_custom, owner_user_id) "
            "VALUES (%s, %s, %s, true, %s) "
            "RETURNING id, name, muscle_group, equipment, is_custom, created_at",
            (name, body.muscle_group, body.equipment, user.id),
        ).fetchone()
    except psycopg.errors.UniqueViolation as error:  # two requests raced past the check above
        raise HTTPException(
            status.HTTP_409_CONFLICT, "An exercise with this name already exists"
        ) from error
    return Exercise(**row)
