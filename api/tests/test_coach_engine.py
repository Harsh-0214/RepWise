"""Unit tests for the coach's rule engine and guardrails (pure functions, no database)."""

from datetime import date

import pytest

from app.coach.engine import (
    KG_INCREMENT,
    LB_INCREMENT_KG,
    PAIN_NOTICE,
    Session,
    Target,
    adherence,
    describe_sets,
    increment_for,
    is_stalled,
    low_volume_muscles,
    mentions_pain,
    next_target,
    round_to,
    workouts_per_week,
)
from app.coach.evals import CASES, check
from app.coach.guardrails import (
    MAX_WEIGHT_CHANGE,
    UnsafeOutput,
    apply_guardrails,
    enforce_plan,
    rules_output,
)
from app.coach.schema import CoachOutput, PlanItem
from app.progress import SetRecord


def sets(weight: float, *reps: int) -> list[SetRecord]:
    return [SetRecord(weight, r) for r in reps]


# --- double progression ---


def test_adds_weight_when_every_set_hits_the_top_of_the_range() -> None:
    assert next_target(sets(60, 12, 12, 12), 8, 12, 2.5) == (62.5, 8, "add_weight")


def test_adds_a_rep_while_inside_the_range() -> None:
    assert next_target(sets(60, 12, 11, 10), 8, 12, 2.5) == (60, 11, "add_reps")


def test_builds_up_when_below_the_range() -> None:
    assert next_target(sets(60, 7, 6, 5), 8, 12, 2.5) == (60, 8, "build_up")


def test_uses_the_heaviest_weight_and_ignores_warmups() -> None:
    last = [SetRecord(40, 12, is_warmup=True), *sets(60, 12, 12), SetRecord(50, 6)]
    assert next_target(last, 8, 12, 2.5) == (62.5, 8, "add_weight")


def test_bodyweight_adds_reps() -> None:
    assert next_target(sets(0, 8, 7), 8, 12, 0) == (0, 8, "add_reps")


def test_no_working_sets_means_no_target() -> None:
    assert next_target([SetRecord(40, 10, is_warmup=True)], 8, 12, 2.5) is None


def test_increment_depends_on_units_and_equipment() -> None:
    assert increment_for("kg", "barbell") == KG_INCREMENT
    assert increment_for("lb", "dumbbell") == LB_INCREMENT_KG
    assert increment_for("kg", "bodyweight") == 0


def test_round_to_a_loadable_weight() -> None:
    assert round_to(91.9, 2.5) == 90
    assert round_to(33.3, 0) == 33.3


# --- stalls, adherence, volume ---


def session(day: int, weight: float, *reps: int) -> Session:
    return Session(date(2026, 12, day), sets(weight, *reps))


def test_stalled_after_three_sessions_without_a_new_best() -> None:
    history = [session(1, 100, 8), session(3, 100, 7), session(5, 100, 8), session(7, 97.5, 8)]
    assert is_stalled(history)


def test_not_stalled_when_a_recent_session_is_a_new_best() -> None:
    history = [session(1, 100, 8), session(3, 100, 7), session(5, 102.5, 8), session(7, 100, 8)]
    assert not is_stalled(history)


def test_not_stalled_without_enough_sessions() -> None:
    assert not is_stalled([session(1, 100, 8), session(3, 100, 8), session(5, 100, 8)])


def test_workouts_per_week_counts_7_day_blocks_oldest_first() -> None:
    today = date(2026, 12, 28)
    days = [date(2026, 12, d) for d in (28, 27, 20, 1)]  # 0, 1, 8 days ago; 27 days ago
    assert workouts_per_week(days, today) == [1, 0, 1, 2]


def test_adherence_does_not_let_extra_sessions_cover_a_missed_week() -> None:
    assert adherence([3, 3, 3, 3], 3) == 1.0
    assert adherence([6, 0, 3, 3], 3) == 0.75
    assert adherence([0, 0, 0, 0], 3) == 0.0


def test_low_volume_checks_major_muscles_against_the_goal() -> None:
    per_muscle = {"chest": 12, "back": 10, "shoulders": 6, "quads": 3}
    assert low_volume_muscles(per_muscle, "muscle") == [
        "shoulders", "quads", "hamstrings", "glutes",
    ]  # fmt: skip
    assert "shoulders" not in low_volume_muscles(per_muscle, "general")


def test_pain_words_are_spotted() -> None:
    assert mentions_pain("Left shoulder HURT on the last set")
    assert mentions_pain("slight knee pain")
    assert not mentions_pain("felt strong today")


def test_describe_sets() -> None:
    assert describe_sets(sets(80, 8, 8, 7)) == "80 kg x 8, 8, 7"


# --- guardrails ---

PLAN = [Target(1, "Bench Press", 62.5, 8, 3, 8, 12, "add_weight")]


def output(**overrides) -> CoachOutput:
    base = dict(summary="Good week.", wins=["Bench is up."], concerns=[], next_week_plan=[])
    base.update(overrides)
    return CoachOutput(**base)


def test_model_weights_are_clamped_to_the_allowed_change() -> None:
    item = PlanItem(exercise_id=1, exercise="Bench", weight_kg=125, reps=30, sets=9, note="Go!")
    plan = enforce_plan([item], PLAN)
    assert plan[0].weight_kg == round(62.5 * (1 + MAX_WEIGHT_CHANGE), 2)
    assert plan[0].reps == 12  # top of the rep range
    assert plan[0].sets == 3  # always the engine's
    assert plan[0].exercise == "Bench Press"  # the real name, not the model's
    low = enforce_plan([item.model_copy(update={"weight_kg": 1})], PLAN)
    assert low[0].weight_kg == round(62.5 * (1 - MAX_WEIGHT_CHANGE), 2)


def test_invented_lifts_are_dropped_and_missing_ones_added() -> None:
    invented = PlanItem(exercise_id=99, exercise="Mystery", weight_kg=10, reps=5, sets=3)
    plan = enforce_plan([invented], PLAN)
    assert [p.exercise_id for p in plan] == [1]
    assert plan[0].weight_kg == 62.5
    assert "add weight" in plan[0].note


@pytest.mark.parametrize("text", ["I'd diagnose this as", "take some ibuprofen", "medication"])
def test_medical_advice_is_rejected(text: str) -> None:
    with pytest.raises(UnsafeOutput):
        apply_guardrails(output(summary=text), PLAN, pain_reported=False)


def test_pain_notice_is_always_kept() -> None:
    safe = apply_guardrails(output(concerns=["Sleep more."]), PLAN, pain_reported=True)
    assert safe.concerns[0] == PAIN_NOTICE


# --- the eval cases, through the rule engine ---


@pytest.mark.parametrize("case", CASES, ids=[c.name for c in CASES])
def test_eval_case_rules_report(case) -> None:
    from app.coach.engine import build_rules_report

    summary, rules = build_rules_report(case.inputs)
    report = rules_output(rules.summary, rules.wins, rules.concerns, rules.plan)
    text = " ".join([report.summary, *report.wins, *report.concerns])
    plan = {t.exercise_id: t.reason for t in rules.plan}
    assert check(case, text, plan) == []
    # The summary the model would see carries numbers only, and one entry per planned lift.
    assert len(summary["exercises"]) == len(report.next_week_plan)
    for item in report.next_week_plan:
        assert item.weight_kg is None or item.weight_kg >= 0


@pytest.mark.parametrize("case", CASES, ids=[c.name for c in CASES])
def test_eval_case_survives_a_wild_model(case) -> None:
    """A model that doubles every weight and invents a lift still can't break the rules."""
    from app.coach.engine import build_rules_report

    _, rules = build_rules_report(case.inputs)
    wild = [
        PlanItem(
            exercise_id=t.exercise_id,
            exercise="x",
            weight_kg=(t.weight_kg or 0) * 2,
            reps=99,
            sets=20,
        )  # fmt: skip
        for t in rules.plan
    ] + [PlanItem(exercise_id=12345, exercise="Invented", weight_kg=500, reps=1, sets=1)]
    safe = apply_guardrails(
        output(next_week_plan=wild), rules.plan, pain_reported=case.inputs.pain_reported
    )
    assert len(safe.next_week_plan) == len(rules.plan)
    for item, target in zip(safe.next_week_plan, rules.plan, strict=True):
        if target.weight_kg:
            assert item.weight_kg <= target.weight_kg * (1 + MAX_WEIGHT_CHANGE) + 0.01
        assert target.rep_low <= item.reps <= max(target.rep_high, target.reps)
    if case.inputs.pain_reported:
        assert PAIN_NOTICE in safe.concerns
