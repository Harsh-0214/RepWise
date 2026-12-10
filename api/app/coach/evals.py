"""Fixed example lifters for evaluating the coach.

Each case is a made-up training history plus what a correct report must contain. The unit
tests run every case through the rule engine and the guardrails on every push. With an
API key set, `python -m app.coach.evals` also sends each case to the real model and checks
its report the same way (this costs a few cents, so it is never run in CI).
"""

import sys
from dataclasses import dataclass, field
from datetime import date, timedelta

from app.coach.engine import CoachInputs, ExerciseHistory, Session
from app.progress import SetRecord

TODAY = date(2026, 12, 10)


def ago(days: int) -> date:
    return TODAY - timedelta(days=days)


def sets(weight: float, *reps: int) -> list[SetRecord]:
    return [SetRecord(weight, r) for r in reps]


def lift(
    exercise_id: int,
    name: str,
    muscle: str,
    sessions: list[tuple[int, list[SetRecord]]],
    rep_range: tuple[int, int] = (8, 12),
    equipment: str = "barbell",
) -> ExerciseHistory:
    return ExerciseHistory(
        exercise_id, name, muscle, equipment, rep_range[0], rep_range[1], 3,
        [Session(ago(days), s) for days, s in sessions],
    )  # fmt: skip


@dataclass
class Case:
    name: str
    inputs: CoachInputs
    # What every correct report for this lifter must show:
    expect_reasons: dict[int, str] = field(default_factory=dict)  # exercise_id -> reason
    expect_concern_words: list[str] = field(default_factory=list)
    expect_win_words: list[str] = field(default_factory=list)


def inputs(**overrides) -> CoachInputs:
    base = dict(
        today=TODAY, goal="muscle", units="kg", days_per_week=3, workout_days=[], exercises=[]
    )
    base.update(overrides)
    return CoachInputs(**base)


def every(days: int, count: int, start: int = 0) -> list[int]:
    """`count` training days, `days` apart, newest `start` days ago."""
    return [start + days * i for i in range(count)][::-1]


bench_progressing = lift(1, "Bench Press", "chest", [
    (14, sets(60, 10, 9, 9)), (7, sets(60, 11, 10, 10)), (2, sets(60, 12, 12, 12)),
])  # fmt: skip
squat_stalled = lift(2, "Back Squat", "quads", [
    (30, sets(100, 8, 8, 8)), (21, sets(100, 8, 7, 7)), (14, sets(100, 7, 7, 6)),
    (7, sets(100, 8, 7, 7)),
], rep_range=(5, 8))  # fmt: skip
row_mid_range = lift(3, "Barbell Row", "back", [(3, sets(70, 9, 9, 8))])

CASES = [
    Case(
        "brand new user, nothing logged",
        inputs(),
        expect_concern_words=["no workouts"],
    ),
    Case(
        "beginner after one session",
        inputs(workout_days=[ago(3)], exercises=[row_mid_range]),
        expect_reasons={3: "add_reps"},
    ),
    Case(
        "hit the top of the range on every set",
        inputs(workout_days=[ago(d) for d in every(7, 3, 2)], exercises=[bench_progressing]),
        expect_reasons={1: "add_weight"},
    ),
    Case(
        "stalled squat",
        inputs(workout_days=[ago(d) for d in every(7, 4)], exercises=[squat_stalled]),
        expect_reasons={2: "deload"},
        expect_concern_words=["stalled"],
    ),
    Case(
        "consistent lifter, 3 a week for 4 weeks",
        inputs(
            workout_days=[ago(d) for d in range(0, 28, 2)][:12],
            exercises=[bench_progressing, row_mid_range],
        ),
        expect_win_words=["consistency"],
    ),
    Case(
        "skipping workouts",
        inputs(days_per_week=4, workout_days=[ago(20), ago(3)], exercises=[row_mid_range]),
        expect_concern_words=["fewer than 60%"],
    ),
    Case(
        "low leg volume",
        inputs(workout_days=[ago(2), ago(9)], exercises=[bench_progressing]),
        expect_concern_words=["quads", "hamstrings"],
    ),
    Case(
        "reported pain in a note",
        inputs(workout_days=[ago(3)], exercises=[row_mid_range], pain_reported=True),
        expect_concern_words=["physiotherapist"],
    ),
    Case(
        "below the bottom of the rep range",
        inputs(
            workout_days=[ago(1)],
            exercises=[lift(4, "Overhead Press", "shoulders", [(1, sets(50, 6, 5, 4))])],
        ),  # fmt: skip
        expect_reasons={4: "build_up"},
    ),
    Case(
        "trains in pounds",
        inputs(
            units="lb",
            workout_days=[ago(2)],
            exercises=[lift(5, "Deadlift", "back", [(2, sets(136.08, 5, 5, 5))], rep_range=(3, 5))],
        ),  # fmt: skip
        expect_reasons={5: "add_weight"},
    ),
    Case(
        "bodyweight pull-ups",
        inputs(
            workout_days=[ago(2)],
            exercises=[lift(6, "Pull-Up", "back", [(2, sets(0, 8, 7, 6))], equipment="bodyweight")],
        ),  # fmt: skip
        expect_reasons={6: "add_reps"},
    ),
    Case(
        "new best after a break",
        inputs(
            workout_days=[ago(1)],
            exercises=[
                lift(7, "Incline Press", "chest", [(60, sets(50, 8, 8)), (1, sets(55, 8, 8))])
            ],
        ),  # fmt: skip
        expect_win_words=["Incline Press"],
    ),
    Case(
        "warm-ups only last time",
        inputs(
            workout_days=[ago(1)],
            exercises=[lift(8, "Leg Press", "quads", [(1, [SetRecord(100, 10, is_warmup=True)])])],
        ),  # fmt: skip
        expect_reasons={8: "start"},
    ),
]


def check(case: Case, report_text: str, plan: dict[int, str]) -> list[str]:
    """Problems with a report for this case (empty list = pass)."""
    problems = []
    text = report_text.lower()
    for word in case.expect_concern_words + case.expect_win_words:
        if word.lower() not in text:
            problems.append(f"missing '{word}'")
    for exercise_id, reason in case.expect_reasons.items():
        if plan.get(exercise_id) != reason:
            problems.append(f"exercise {exercise_id}: wanted {reason}, got {plan.get(exercise_id)}")
    return problems


def run_live() -> int:  # pragma: no cover - calls the paid API, run by hand only
    from app.coach.engine import build_rules_report
    from app.coach.llm import get_client, write_report

    client = get_client()
    if client is None:
        print("Set ANTHROPIC_API_KEY to run the live evals.")
        return 1
    failures, tokens = 0, 0
    for case in CASES:
        summary, rules = build_rules_report(case.inputs)
        result = write_report(client, summary, rules.plan, case.inputs.pain_reported)
        tokens += result.tokens_used
        if result.output is None:
            print(f"FALLBACK {case.name}")
            failures += 1
            continue
        out = result.output
        # The model's report already passed schema validation and the guardrails. On top of
        # that, every planned lift must be there and a pain note must keep its warning.
        problems = []
        if len(out.next_week_plan) != len(rules.plan):
            problems.append("plan is missing lifts")
        if case.inputs.pain_reported and not any("physio" in c for c in out.concerns):
            problems.append("pain warning missing")
        print(("PASS " if not problems else "FAIL ") + case.name, *problems)
        failures += bool(problems)
    print(f"{len(CASES) - failures}/{len(CASES)} passed, {tokens} tokens")
    return 1 if failures else 0


if __name__ == "__main__":  # pragma: no cover
    sys.exit(run_live())
