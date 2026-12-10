"""The shape of a coach report. The model's JSON must match CoachOutput or it is rejected."""

from typing import Annotated, Literal

from pydantic import BaseModel, Field

ShortText = Annotated[str, Field(min_length=1, max_length=300)]


class PlanItem(BaseModel):
    exercise_id: int
    exercise: str = Field(max_length=120)
    weight_kg: float | None = Field(ge=0, le=1000)
    reps: int = Field(ge=1, le=100)
    sets: int = Field(ge=1, le=20)
    note: str = Field(default="", max_length=300)


class CoachOutput(BaseModel):
    """What the model must return (and what the rule engine produces on its own)."""

    summary: str = Field(min_length=1, max_length=800)
    wins: list[ShortText] = Field(max_length=6)
    concerns: list[ShortText] = Field(max_length=6)
    next_week_plan: list[PlanItem] = Field(max_length=12)


class CoachReport(CoachOutput):
    """What the API returns: the validated output plus where it came from."""

    source: Literal["ai", "rules"]
    disclaimer: str


DISCLAIMER = (
    "RepWise's coach is not medical advice. If something hurts, stop and talk to a doctor "
    "or physiotherapist."
)
