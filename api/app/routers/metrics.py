"""Daily health metrics: bodyweight, sleep, water and body measurements."""

from datetime import date, timedelta
from typing import Annotated

import psycopg
from fastapi import APIRouter, HTTPException, Query, status
from pydantic import BaseModel, Field, model_validator

from app.auth import CurrentUser, Db
from app.metrics import average, change, rolling_average

router = APIRouter(prefix="/metrics", tags=["health"])

FIELDS = (
    "weight_kg", "sleep_hours", "water_ml",
    "waist_cm", "chest_cm", "hips_cm", "arm_cm", "thigh_cm",
)  # fmt: skip


class MetricsIn(BaseModel):
    """PUT replaces the whole day, so a field left out is cleared for that day."""

    weight_kg: float | None = Field(default=None, ge=20, le=400)
    sleep_hours: float | None = Field(default=None, ge=0, le=24)
    water_ml: int | None = Field(default=None, ge=0, le=20000)
    waist_cm: float | None = Field(default=None, ge=10, le=300)
    chest_cm: float | None = Field(default=None, ge=10, le=300)
    hips_cm: float | None = Field(default=None, ge=10, le=300)
    arm_cm: float | None = Field(default=None, ge=10, le=300)
    thigh_cm: float | None = Field(default=None, ge=10, le=300)

    @model_validator(mode="after")
    def at_least_one(self) -> "MetricsIn":
        if all(getattr(self, f) is None for f in FIELDS):
            raise ValueError("log at least one value")
        return self


class MetricsDay(BaseModel):
    date: date
    weight_kg: float | None
    sleep_hours: float | None
    water_ml: int | None
    waist_cm: float | None
    chest_cm: float | None
    hips_cm: float | None
    arm_cm: float | None
    thigh_cm: float | None
    weight_kg_7d_avg: float | None = None  # filled in by GET /metrics


class MetricsSummary(BaseModel):
    today: date
    latest_weight_kg: float | None
    latest_weight_date: date | None
    weight_7d_avg: float | None
    weight_7d_change: float | None  # this week's average minus last week's
    sleep_7d_avg: float | None
    water_7d_avg: float | None
    days_logged_7d: int


SELECT_DAY = """
    SELECT date, weight_kg, sleep_hours, water_ml, waist_cm, chest_cm, hips_cm, arm_cm, thigh_cm
    FROM body_metrics
"""


def user_today(db: psycopg.Connection, timezone: str) -> date:
    """Today's date where the user is, not where the server is."""
    return db.execute("SELECT (now() AT TIME ZONE %s)::date AS d", (timezone,)).fetchone()["d"]


def check_not_future(db: psycopg.Connection, timezone: str, day: date) -> None:
    if day > user_today(db, timezone):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "date: can't log a future day")


@router.put("/{day}")
def save_day(day: date, body: MetricsIn, user: CurrentUser, db: Db) -> MetricsDay:
    check_not_future(db, user.timezone, day)
    # INSERT ... ON CONFLICT DO UPDATE is an "upsert": create the day, or replace it if it exists.
    row = db.execute(
        """
        INSERT INTO body_metrics (user_id, date, weight_kg, sleep_hours, water_ml,
                                  waist_cm, chest_cm, hips_cm, arm_cm, thigh_cm)
        VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
        ON CONFLICT (user_id, date) DO UPDATE SET
            weight_kg = EXCLUDED.weight_kg, sleep_hours = EXCLUDED.sleep_hours,
            water_ml = EXCLUDED.water_ml, waist_cm = EXCLUDED.waist_cm,
            chest_cm = EXCLUDED.chest_cm, hips_cm = EXCLUDED.hips_cm,
            arm_cm = EXCLUDED.arm_cm, thigh_cm = EXCLUDED.thigh_cm, updated_at = now()
        RETURNING date, weight_kg, sleep_hours, water_ml, waist_cm, chest_cm, hips_cm,
                  arm_cm, thigh_cm
        """,
        (
            user.id,
            day,
            body.weight_kg,
            body.sleep_hours,
            body.water_ml,
            body.waist_cm,
            body.chest_cm,
            body.hips_cm,
            body.arm_cm,
            body.thigh_cm,
        ),  # fmt: skip
    ).fetchone()
    return MetricsDay(**row)


@router.get("/summary")
def summary(user: CurrentUser, db: Db) -> MetricsSummary:
    today = user_today(db, user.timezone)
    rows = db.execute(
        SELECT_DAY + " WHERE user_id = %s AND date BETWEEN %s AND %s ORDER BY date",
        (user.id, today - timedelta(days=13), today),
    ).fetchall()
    this_week = [r for r in rows if r["date"] > today - timedelta(days=7)]
    last_week = [r for r in rows if r["date"] <= today - timedelta(days=7)]
    latest = db.execute(
        "SELECT date, weight_kg FROM body_metrics "
        "WHERE user_id = %s AND weight_kg IS NOT NULL ORDER BY date DESC LIMIT 1",
        (user.id,),
    ).fetchone()

    def avg(rows: list[dict], field: str) -> float | None:
        return average([float(r[field]) if r[field] is not None else None for r in rows])

    weight_now = avg(this_week, "weight_kg")
    return MetricsSummary(
        today=today,
        latest_weight_kg=latest["weight_kg"] if latest else None,
        latest_weight_date=latest["date"] if latest else None,
        weight_7d_avg=weight_now,
        weight_7d_change=change(weight_now, avg(last_week, "weight_kg")),
        sleep_7d_avg=avg(this_week, "sleep_hours"),
        water_7d_avg=avg(this_week, "water_ml"),
        days_logged_7d=len(this_week),
    )


@router.get("")
def list_days(
    user: CurrentUser,
    db: Db,
    from_date: Annotated[date | None, Query(alias="from")] = None,
    to_date: Annotated[date | None, Query(alias="to")] = None,
) -> list[MetricsDay]:
    """Logged days, oldest first. Defaults to the last 30 days."""
    end = to_date or user_today(db, user.timezone)
    start = from_date or end - timedelta(days=29)
    if start > end:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "from must not be after to")
    if (end - start).days > 366:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "ask for at most a year")
    # Read 6 extra days before the range, so the first days' 7-day averages are complete.
    rows = db.execute(
        SELECT_DAY + " WHERE user_id = %s AND date BETWEEN %s AND %s ORDER BY date",
        (user.id, start - timedelta(days=6), end),
    ).fetchall()
    weights = [
        (r["date"], float(r["weight_kg"]) if r["weight_kg"] is not None else None) for r in rows
    ]
    averages = dict(rolling_average(weights))
    return [
        MetricsDay(**r, weight_kg_7d_avg=averages[r["date"]]) for r in rows if r["date"] >= start
    ]


@router.get("/{day}")
def get_day(day: date, user: CurrentUser, db: Db) -> MetricsDay:
    row = db.execute(SELECT_DAY + " WHERE user_id = %s AND date = %s", (user.id, day)).fetchone()
    if row is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Nothing logged for this day")
    return MetricsDay(**row)


@router.delete("/{day}", status_code=status.HTTP_204_NO_CONTENT)
def delete_day(day: date, user: CurrentUser, db: Db) -> None:
    deleted = db.execute(
        "DELETE FROM body_metrics WHERE user_id = %s AND date = %s RETURNING id", (user.id, day)
    ).fetchone()
    if deleted is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Nothing logged for this day")
