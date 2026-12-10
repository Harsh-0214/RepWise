"""Limits on what the model may say, enforced in code (not just asked for in the prompt).

1. The plan can only contain lifts the engine planned, and each weight must stay within
   MAX_WEIGHT_CHANGE of the engine's number. Reps stay inside the engine's rep range.
2. No medical advice: text that talks about diagnosis, medication and the like is rejected.
3. If a note mentioned pain, the pain notice is always in the concerns, whatever the model said.
"""

from app.coach.engine import PAIN_NOTICE, Target
from app.coach.schema import CoachOutput, PlanItem

MAX_WEIGHT_CHANGE = 0.05  # the model may move a weight by at most 5% from the engine's

# Words that mean the text has drifted into medical advice. Lower-case stems.
MEDICAL_TERMS = ("diagnos", "medication", "medicine", "prescri", "dosage", "steroid", "ibuprofen")


class UnsafeOutput(ValueError):
    """The model's text broke a rule we can't fix by clamping. Treated like invalid JSON."""


def check_text(output: CoachOutput) -> None:
    texts = [output.summary, *output.wins, *output.concerns]
    texts += [item.note for item in output.next_week_plan]
    for text in texts:
        lowered = text.lower()
        for term in MEDICAL_TERMS:
            if term in lowered:
                raise UnsafeOutput(f"medical term in output: {term}")


def clamp(value: float, low: float, high: float) -> float:
    return max(low, min(high, value))


def enforce_plan(items: list[PlanItem], engine_plan: list[Target]) -> list[PlanItem]:
    """One plan item per engine target, in the engine's order. The model's weight and reps
    are kept only inside the allowed limits; anything it invented is dropped."""
    from_model = {item.exercise_id: item for item in items}
    plan = []
    for target in engine_plan:
        item = from_model.get(target.exercise_id)
        note = item.note if item else ""
        weight = target.weight_kg
        if item and target.weight_kg is not None and item.weight_kg is not None:
            low = target.weight_kg * (1 - MAX_WEIGHT_CHANGE)
            high = target.weight_kg * (1 + MAX_WEIGHT_CHANGE)
            weight = round(clamp(item.weight_kg, low, high), 2)
        reps = target.reps
        if item:
            reps = int(clamp(item.reps, target.rep_low, max(target.rep_high, target.reps)))
        plan.append(
            PlanItem(
                exercise_id=target.exercise_id,
                exercise=target.exercise,  # always the real name, never the model's
                weight_kg=weight,
                reps=reps,
                sets=target.sets,
                note=note or target.explanation,
            )
        )
    return plan


def apply_guardrails(
    output: CoachOutput, engine_plan: list[Target], pain_reported: bool
) -> CoachOutput:
    """Raises UnsafeOutput for text we must not show; otherwise returns a safe copy."""
    check_text(output)
    concerns = list(output.concerns)
    if pain_reported and PAIN_NOTICE not in concerns:
        concerns = [PAIN_NOTICE, *concerns][:6]
    return CoachOutput(
        summary=output.summary,
        wins=output.wins,
        concerns=concerns,
        next_week_plan=enforce_plan(output.next_week_plan, engine_plan),
    )


def rules_output(report_summary: str, wins: list[str], concerns: list[str],
                 engine_plan: list[Target]) -> CoachOutput:  # fmt: skip
    """The fallback: the engine's own report in the same shape as the model's."""
    return CoachOutput(
        summary=report_summary,
        wins=wins[:6],
        concerns=concerns[:6],
        next_week_plan=enforce_plan([], engine_plan),
    )
