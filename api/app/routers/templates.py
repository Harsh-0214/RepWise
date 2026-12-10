"""Workout templates: a named list of exercises with target sets and reps, e.g. "Push day"."""

from datetime import datetime

import psycopg
from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel, Field, model_validator

from app.auth import CurrentUser, Db

router = APIRouter(prefix="/templates", tags=["templates"])


class TemplateExerciseIn(BaseModel):
    exercise_id: int
    target_sets: int = Field(default=3, ge=1, le=20)
    target_rep_min: int = Field(default=8, ge=1, le=100)
    target_rep_max: int = Field(default=12, ge=1, le=100)

    @model_validator(mode="after")
    def rep_range_in_order(self) -> "TemplateExerciseIn":
        if self.target_rep_min > self.target_rep_max:
            raise ValueError("target_rep_min must not be above target_rep_max")
        return self


class TemplateIn(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    exercises: list[TemplateExerciseIn] = Field(max_length=30)


class TemplateUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=60)
    exercises: list[TemplateExerciseIn] | None = Field(default=None, max_length=30)


class TemplateExercise(BaseModel):
    exercise_id: int
    name: str
    muscle_group: str
    position: int
    target_sets: int
    target_rep_min: int
    target_rep_max: int


class Template(BaseModel):
    id: int
    name: str
    created_at: datetime
    exercises: list[TemplateExercise]


def check_exercises_visible(db: psycopg.Connection, user_id: int, exercise_ids: list[int]) -> None:
    """Every exercise must be built-in or the user's own custom one, never someone else's."""
    if not exercise_ids:
        return
    found = db.execute(
        "SELECT count(*) AS n FROM exercises "
        "WHERE id = ANY(%s) AND (owner_user_id IS NULL OR owner_user_id = %s)",
        (list(set(exercise_ids)), user_id),
    ).fetchone()["n"]
    if found != len(set(exercise_ids)):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Unknown exercise")


def load_template(db: psycopg.Connection, user_id: int, template_id: int) -> Template:
    row = db.execute(
        "SELECT id, name, created_at FROM workout_templates WHERE id = %s AND user_id = %s",
        (template_id, user_id),
    ).fetchone()
    if row is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Template not found")
    exercises = db.execute(
        """
        SELECT te.exercise_id, e.name, e.muscle_group, te.position,
               te.target_sets, te.target_rep_min, te.target_rep_max
        FROM template_exercises te JOIN exercises e ON e.id = te.exercise_id
        WHERE te.template_id = %s
        ORDER BY te.position
        """,
        (template_id,),
    ).fetchall()
    return Template(**row, exercises=[TemplateExercise(**e) for e in exercises])


def replace_exercises(
    db: psycopg.Connection, template_id: int, exercises: list[TemplateExerciseIn]
) -> None:
    db.execute("DELETE FROM template_exercises WHERE template_id = %s", (template_id,))
    for position, item in enumerate(exercises):
        db.execute(
            "INSERT INTO template_exercises "
            "(template_id, exercise_id, position, target_sets, target_rep_min, target_rep_max) "
            "VALUES (%s, %s, %s, %s, %s, %s)",
            (
                template_id,
                item.exercise_id,
                position,
                item.target_sets,
                item.target_rep_min,
                item.target_rep_max,
            ),
        )


@router.get("")
def list_templates(user: CurrentUser, db: Db) -> list[Template]:
    ids = db.execute(
        "SELECT id FROM workout_templates WHERE user_id = %s ORDER BY name", (user.id,)
    ).fetchall()
    return [load_template(db, user.id, row["id"]) for row in ids]


@router.post("", status_code=status.HTTP_201_CREATED)
def create_template(body: TemplateIn, user: CurrentUser, db: Db) -> Template:
    check_exercises_visible(db, user.id, [e.exercise_id for e in body.exercises])
    row = db.execute(
        "INSERT INTO workout_templates (user_id, name) VALUES (%s, %s) RETURNING id",
        (user.id, body.name.strip()),
    ).fetchone()
    replace_exercises(db, row["id"], body.exercises)
    return load_template(db, user.id, row["id"])


@router.get("/{template_id}")
def get_template(template_id: int, user: CurrentUser, db: Db) -> Template:
    return load_template(db, user.id, template_id)


@router.patch("/{template_id}")
def update_template(template_id: int, body: TemplateUpdate, user: CurrentUser, db: Db) -> Template:
    load_template(db, user.id, template_id)  # 404 unless it's the user's
    if body.name is not None:
        db.execute(
            "UPDATE workout_templates SET name = %s, updated_at = now() "
            "WHERE id = %s AND user_id = %s",
            (body.name.strip(), template_id, user.id),
        )
    if body.exercises is not None:
        check_exercises_visible(db, user.id, [e.exercise_id for e in body.exercises])
        replace_exercises(db, template_id, body.exercises)
    return load_template(db, user.id, template_id)


@router.delete("/{template_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_template(template_id: int, user: CurrentUser, db: Db) -> None:
    deleted = db.execute(
        "DELETE FROM workout_templates WHERE id = %s AND user_id = %s RETURNING id",
        (template_id, user.id),
    ).fetchone()
    if deleted is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Template not found")
