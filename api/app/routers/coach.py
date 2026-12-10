"""The coach: a weekly report and a next-workout suggestion.

Both are worked out by the rule engine (app/coach/engine.py). The weekly report can also be
written up by the AI model when ANTHROPIC_API_KEY is set; its output is validated and
guarded, and the rule-based report is used whenever it fails.
"""

import hashlib
import json
from collections import defaultdict
from datetime import date, datetime, timedelta
from typing import Annotated, Literal

import anthropic
import psycopg
from fastapi import APIRouter, Depends, HTTPException, Query, status
from psycopg.types.json import Jsonb
from pydantic import BaseModel, Field

from app.auth import CurrentUser, Db, User
from app.coach import llm
from app.coach.engine import (
    DEFAULT_TARGET_SETS,
    WINDOW_DAYS,
    CoachInputs,
    ExerciseHistory,
    Session,
    build_rules_report,
    mentions_pain,
    rep_range_for,
    target_for,
)
from app.coach.guardrails import rules_output
from app.coach.schema import DISCLAIMER, CoachReport
from app.config import get_settings
from app.progress import SetRecord
from app.routers.metrics import summary as metrics_summary
from app.routers.metrics import user_today

router = APIRouter(prefix="/coach", tags=["coach"])

HISTORY_DAYS = 120  # how far back the engine looks for each lift's sessions

CoachClient = Annotated[anthropic.Anthropic | None, Depends(llm.get_client)]


class WeeklyReportRequest(BaseModel):
    days_per_week: int = Field(default=3, ge=1, le=7)


class SavedReport(BaseModel):
    id: int
    week_start: date
    created_at: datetime
    source: Literal["ai", "rules"]
    model: str | None
    tokens_used: int
    cached: bool = False
    report: CoachReport


class NextWorkoutRequest(BaseModel):
    template_id: int | None = None  # None = repeat the lifts from the last workout


class NextExercise(BaseModel):
    exercise_id: int
    exercise: str
    weight_kg: float | None
    reps: int
    sets: int
    rep_low: int
    rep_high: int
    reason: str
    explanation: str


class NextWorkout(BaseModel):
    based_on: str  # the template name, or "your last workout"
    template_id: int | None
    exercises: list[NextExercise]


def load_histories(
    db: psycopg.Connection, user: User, exercise_ids: list[int] | None = None
) -> list[ExerciseHistory]:
    """Each exercise's recent sessions, plus its rep range from the user's templates."""
    rows = db.execute(
        """
        SELECT w.id AS workout_id, (w.started_at AT TIME ZONE %s)::date AS day,
               e.id AS exercise_id, e.name, e.muscle_group, e.equipment,
               s.weight_kg, s.reps, s.is_warmup
        FROM workout_sets s
        JOIN workouts w ON w.id = s.workout_id
        JOIN exercises e ON e.id = s.exercise_id
        WHERE w.user_id = %s AND w.started_at >= now() - make_interval(days => %s)
        ORDER BY w.started_at, s.completed_at, s.id
        """,
        (user.timezone, user.id, HISTORY_DAYS),
    ).fetchall()
    ranges = template_ranges(db, user.id)

    info: dict[int, dict] = {}
    sessions: dict[int, dict[int, Session]] = defaultdict(dict)  # exercise -> workout -> sets
    for row in rows:
        info[row["exercise_id"]] = row
        by_workout = sessions[row["exercise_id"]]
        if row["workout_id"] not in by_workout:
            by_workout[row["workout_id"]] = Session(row["day"], [])
        by_workout[row["workout_id"]].sets.append(
            SetRecord(float(row["weight_kg"]), row["reps"], row["is_warmup"])
        )

    histories = []
    for exercise_id, row in info.items():
        if exercise_ids is not None and exercise_id not in exercise_ids:
            continue
        low, high, sets = ranges.get(exercise_id, (*rep_range_for(user.goal), DEFAULT_TARGET_SETS))
        histories.append(
            ExerciseHistory(
                exercise_id,
                row["name"],
                row["muscle_group"],
                row["equipment"],
                low,
                high,
                sets,
                list(sessions[exercise_id].values()),
            )  # fmt: skip
        )
    return histories


def template_ranges(db: psycopg.Connection, user_id: int) -> dict[int, tuple[int, int, int]]:
    """exercise_id -> (rep_min, rep_max, sets) from the most recently edited template."""
    rows = db.execute(
        """
        SELECT DISTINCT ON (te.exercise_id) te.exercise_id,
               te.target_rep_min, te.target_rep_max, te.target_sets
        FROM template_exercises te
        JOIN workout_templates t ON t.id = te.template_id
        WHERE t.user_id = %s
        ORDER BY te.exercise_id, t.updated_at DESC
        """,
        (user_id,),
    ).fetchall()
    return {
        r["exercise_id"]: (r["target_rep_min"], r["target_rep_max"], r["target_sets"]) for r in rows
    }


def load_inputs(db: psycopg.Connection, user: User, days_per_week: int) -> CoachInputs:
    today = user_today(db, user.timezone)
    workouts = db.execute(
        "SELECT (started_at AT TIME ZONE %s)::date AS day, notes FROM workouts "
        "WHERE user_id = %s AND ended_at IS NOT NULL "
        "AND (started_at AT TIME ZONE %s)::date > %s",
        (user.timezone, user.id, user.timezone, today - timedelta(days=WINDOW_DAYS)),
    ).fetchall()
    health = metrics_summary(user, db)
    return CoachInputs(
        today=today,
        goal=user.goal,
        units=user.units,
        days_per_week=days_per_week,
        workout_days=[w["day"] for w in workouts],
        exercises=load_histories(db, user),
        # Notes are only scanned for pain words here; their text never goes to the model.
        pain_reported=any(mentions_pain(w["notes"]) for w in workouts),
        weight_7d_avg=health.weight_7d_avg,
        weight_7d_change=health.weight_7d_change,
    )


def week_start(today: date) -> date:
    return today - timedelta(days=today.weekday())


def to_saved(row: dict, cached: bool = False) -> SavedReport:
    return SavedReport(
        id=row["id"],
        week_start=row["week_start"],
        created_at=row["created_at"],
        source=row["source"],
        model=row["model"],
        tokens_used=row["tokens_used"],
        cached=cached,
        report=CoachReport(**row["output"]),
    )


@router.post("/weekly-report")
def weekly_report(
    body: WeeklyReportRequest, user: CurrentUser, db: Db, client: CoachClient
) -> SavedReport:
    inputs = load_inputs(db, user, body.days_per_week)
    summary, rules = build_rules_report(inputs)
    monday = week_start(inputs.today)

    # Cache: the same week and the same data (and the same AI on/off) give the same report.
    key_source = json.dumps({"summary": summary, "ai": client is not None}, sort_keys=True)
    input_hash = hashlib.sha256(key_source.encode()).hexdigest()
    cached = db.execute(
        "SELECT * FROM coach_reports WHERE user_id = %s AND week_start = %s AND input_hash = %s "
        "ORDER BY created_at DESC LIMIT 1",
        (user.id, monday, input_hash),
    ).fetchone()
    if cached:
        return to_saved(cached, cached=True)

    made_today = db.execute(
        "SELECT count(*) AS n FROM coach_reports "
        "WHERE user_id = %s AND created_at > now() - interval '1 day'",
        (user.id,),
    ).fetchone()["n"]
    limit = get_settings().coach_daily_limit
    if made_today >= limit:
        raise HTTPException(
            status.HTTP_429_TOO_MANY_REQUESTS,
            f"The coach makes up to {limit} new reports a day. Try again tomorrow.",
        )

    result = None
    if client is not None:
        result = llm.write_report(client, summary, rules.plan, inputs.pain_reported)
    if result is not None and result.output is not None:
        output, source = result.output, "ai"
    else:
        output = rules_output(rules.summary, rules.wins, rules.concerns, rules.plan)
        source = "rules"
    report = CoachReport(**output.model_dump(), source=source, disclaimer=DISCLAIMER)

    row = db.execute(
        """
        INSERT INTO coach_reports
            (user_id, week_start, input_hash, input_summary, output, source, model, tokens_used)
        VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
        RETURNING *
        """,
        (
            user.id,
            monday,
            input_hash,
            Jsonb(summary),
            Jsonb(report.model_dump()),
            source,
            result.model if result else None,
            result.tokens_used if result else 0,
        ),  # fmt: skip
    ).fetchone()
    return to_saved(row)


@router.get("/reports")
def list_reports(
    user: CurrentUser, db: Db, limit: Annotated[int, Query(ge=1, le=50)] = 10
) -> list[SavedReport]:
    rows = db.execute(
        "SELECT * FROM coach_reports WHERE user_id = %s ORDER BY created_at DESC LIMIT %s",
        (user.id, limit),
    ).fetchall()
    return [to_saved(row) for row in rows]


@router.post("/next-workout")
def next_workout(body: NextWorkoutRequest, user: CurrentUser, db: Db) -> NextWorkout:
    """Targets for each lift of a template (or of the last workout), from the rule engine
    alone. No AI call, so it's instant and free."""
    if body.template_id is not None:
        template = db.execute(
            "SELECT id, name FROM workout_templates WHERE id = %s AND user_id = %s",
            (body.template_id, user.id),
        ).fetchone()
        if template is None:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Template not found")
        planned = db.execute(
            "SELECT te.exercise_id, e.name, e.muscle_group, e.equipment, te.target_sets, "
            "te.target_rep_min, te.target_rep_max "
            "FROM template_exercises te JOIN exercises e ON e.id = te.exercise_id "
            "WHERE te.template_id = %s ORDER BY te.position",
            (template["id"],),
        ).fetchall()
        based_on = template["name"]
    else:
        last = db.execute(
            "SELECT id FROM workouts WHERE user_id = %s AND ended_at IS NOT NULL "
            "ORDER BY started_at DESC LIMIT 1",
            (user.id,),
        ).fetchone()
        planned = []
        if last:
            planned = db.execute(
                "SELECT s.exercise_id, e.name, e.muscle_group, e.equipment, "
                "min(s.completed_at) AS first_set "
                "FROM workout_sets s JOIN exercises e ON e.id = s.exercise_id "
                "WHERE s.workout_id = %s GROUP BY s.exercise_id, e.id ORDER BY first_set",
                (last["id"],),
            ).fetchall()
        based_on = "your last workout"

    histories = {h.exercise_id: h for h in load_histories(db, user)}
    ranges = template_ranges(db, user.id)
    exercises = []
    for item in planned:
        if "target_rep_min" in item:  # from the chosen template
            low, high, sets = item["target_rep_min"], item["target_rep_max"], item["target_sets"]
        else:
            low, high, sets = ranges.get(
                item["exercise_id"], (*rep_range_for(user.goal), DEFAULT_TARGET_SETS)
            )
        past = histories.get(item["exercise_id"])
        history = ExerciseHistory(
            item["exercise_id"], item["name"], item["muscle_group"], item["equipment"],
            low, high, sets, past.sessions if past else [],
        )  # fmt: skip
        target = target_for(history, user.units)
        exercises.append(
            NextExercise(
                exercise_id=target.exercise_id,
                exercise=target.exercise,
                weight_kg=target.weight_kg,
                reps=target.reps,
                sets=target.sets,
                rep_low=low,
                rep_high=high,
                reason=target.reason,
                explanation=target.explanation,
            )
        )
    return NextWorkout(based_on=based_on, template_id=body.template_id, exercises=exercises)
