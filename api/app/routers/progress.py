"""Progress: per-exercise history with records, and weekly training volume per muscle group."""

from collections import defaultdict
from datetime import date, datetime
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, status
from pydantic import BaseModel

from app.auth import CurrentUser, Db
from app.progress import (
    SetRecord,
    best_set,
    estimate_1rm,
    personal_records,
    record_breaks,
    volume_kg,
)

router = APIRouter(prefix="/progress", tags=["progress"])


class SessionPoint(BaseModel):
    """One workout's result for one exercise: a point on the progress chart."""

    workout_id: int
    date: date
    best_weight_kg: float
    best_reps: int
    estimated_1rm_kg: float
    volume_kg: float
    sets: list[dict]  # [{"weight_kg", "reps", "is_warmup"}], for the "last time" hint


class Records(BaseModel):
    heaviest_weight_kg: float | None
    best_estimated_1rm_kg: float | None
    most_reps: int | None
    best_session_volume_kg: float | None


class ExerciseProgress(BaseModel):
    exercise_id: int
    name: str
    muscle_group: str
    sessions: list[SessionPoint]  # oldest first
    records: Records


class LoggedExercise(BaseModel):
    exercise_id: int
    name: str
    muscle_group: str
    session_count: int
    last_done: datetime


class RecentRecord(BaseModel):
    """A new best estimated 1RM, for the "recent records" list on the home screen."""

    exercise_id: int
    name: str
    workout_id: int
    date: date
    weight_kg: float
    reps: int
    estimated_1rm_kg: float
    previous_best_kg: float


class WeekVolume(BaseModel):
    week_start: date  # Monday
    muscle_group: str
    sets: int
    volume_kg: float


@router.get("/exercises")
def logged_exercises(user: CurrentUser, db: Db) -> list[LoggedExercise]:
    """Exercises the user has logged at least one working set of, most recent first."""
    rows = db.execute(
        """
        SELECT e.id AS exercise_id, e.name, e.muscle_group,
               count(DISTINCT w.id) AS session_count, max(s.completed_at) AS last_done
        FROM workout_sets s
        JOIN workouts w ON w.id = s.workout_id
        JOIN exercises e ON e.id = s.exercise_id
        WHERE w.user_id = %s AND NOT s.is_warmup
        GROUP BY e.id
        ORDER BY last_done DESC
        """,
        (user.id,),
    ).fetchall()
    return [LoggedExercise(**row) for row in rows]


@router.get("/records")
def recent_records(
    user: CurrentUser, db: Db, limit: Annotated[int, Query(ge=1, le=20)] = 5
) -> list[RecentRecord]:
    """The user's most recent personal records (new best estimated 1RM), newest first."""
    rows = db.execute(
        """
        SELECT s.exercise_id, e.name, w.id AS workout_id,
               (w.started_at AT TIME ZONE %s)::date AS day,
               s.weight_kg, s.reps, s.is_warmup
        FROM workout_sets s
        JOIN workouts w ON w.id = s.workout_id
        JOIN exercises e ON e.id = s.exercise_id
        WHERE w.user_id = %s AND w.ended_at IS NOT NULL
        ORDER BY s.exercise_id, w.started_at, s.completed_at, s.id
        """,
        (user.timezone, user.id),
    ).fetchall()

    # exercise -> workout -> sets, keeping the date order from the query.
    grouped: dict[int, dict[int, list[SetRecord]]] = defaultdict(lambda: defaultdict(list))
    info: dict[int, date] = {}
    names: dict[int, str] = {}
    for row in rows:
        grouped[row["exercise_id"]][row["workout_id"]].append(
            SetRecord(float(row["weight_kg"]), row["reps"], row["is_warmup"])
        )
        names[row["exercise_id"]] = row["name"]
        info[row["workout_id"]] = row["day"]

    found: list[RecentRecord] = []
    for exercise_id, by_workout in grouped.items():
        workout_ids = list(by_workout)
        for brk in record_breaks(list(by_workout.values())):
            workout_id = workout_ids[brk.session_index]
            found.append(
                RecentRecord(
                    exercise_id=exercise_id,
                    name=names[exercise_id],
                    workout_id=workout_id,
                    date=info[workout_id],
                    weight_kg=brk.best.weight_kg,
                    reps=brk.best.reps,
                    estimated_1rm_kg=brk.estimated_1rm_kg,
                    previous_best_kg=brk.previous_best_kg,
                )
            )
    found.sort(key=lambda r: (r.date, r.workout_id), reverse=True)
    return found[:limit]


@router.get("/exercise/{exercise_id}")
def exercise_progress(exercise_id: int, user: CurrentUser, db: Db) -> ExerciseProgress:
    exercise = db.execute(
        "SELECT id, name, muscle_group FROM exercises "
        "WHERE id = %s AND (owner_user_id IS NULL OR owner_user_id = %s)",
        (exercise_id, user.id),
    ).fetchone()
    if exercise is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Exercise not found")

    rows = db.execute(
        """
        SELECT w.id AS workout_id, (w.started_at AT TIME ZONE %s)::date AS day,
               s.weight_kg, s.reps, s.is_warmup
        FROM workout_sets s JOIN workouts w ON w.id = s.workout_id
        WHERE w.user_id = %s AND s.exercise_id = %s
        ORDER BY w.started_at, s.completed_at, s.id
        """,
        (user.timezone, user.id, exercise_id),
    ).fetchall()

    # Group the flat rows into one list of sets per workout, keeping workout order.
    by_workout: dict[int, list[SetRecord]] = defaultdict(list)
    days: dict[int, date] = {}
    for row in rows:
        by_workout[row["workout_id"]].append(
            SetRecord(float(row["weight_kg"]), row["reps"], row["is_warmup"])
        )
        days[row["workout_id"]] = row["day"]

    sessions = []
    for workout_id, sets in by_workout.items():
        top = best_set(sets)
        if top is None:  # only warm-ups that day
            continue
        sessions.append(
            SessionPoint(
                workout_id=workout_id,
                date=days[workout_id],
                best_weight_kg=top.weight_kg,
                best_reps=top.reps,
                estimated_1rm_kg=estimate_1rm(top.weight_kg, top.reps),
                volume_kg=volume_kg(sets),
                sets=[
                    {"weight_kg": s.weight_kg, "reps": s.reps, "is_warmup": s.is_warmup}
                    for s in sets
                ],
            )
        )

    records = personal_records(list(by_workout.values()))
    return ExerciseProgress(
        exercise_id=exercise["id"],
        name=exercise["name"],
        muscle_group=exercise["muscle_group"],
        sessions=sessions,
        records=Records(**records.__dict__),
    )


@router.get("/volume")
def weekly_volume(
    user: CurrentUser,
    db: Db,
    weeks: Annotated[int, Query(ge=1, le=52)] = 8,
) -> list[WeekVolume]:
    """Working sets and kg moved per muscle group per week (weeks start Monday, user's time
    zone), for the last `weeks` weeks including this one."""
    rows = db.execute(
        """
        SELECT date_trunc('week', w.started_at AT TIME ZONE %s)::date AS week_start,
               e.muscle_group,
               count(*) AS sets,
               sum(s.weight_kg * s.reps) AS volume_kg
        FROM workout_sets s
        JOIN workouts w ON w.id = s.workout_id
        JOIN exercises e ON e.id = s.exercise_id
        WHERE w.user_id = %s
          AND NOT s.is_warmup
          AND w.started_at AT TIME ZONE %s
              >= date_trunc('week', now() AT TIME ZONE %s) - make_interval(weeks => %s - 1)
        GROUP BY week_start, e.muscle_group
        ORDER BY week_start, e.muscle_group
        """,
        (user.timezone, user.id, user.timezone, user.timezone, weeks),
    ).fetchall()
    return [WeekVolume(**row) for row in rows]
