"""The coach's rule engine: plain, tested Python that does all of the training math.

The AI model never calculates anything. It only explains what this engine decided, and
guardrails.py checks that it stuck to these numbers. Everything here is a pure function
(no database, no network), so every rule has a unit test.
"""

from dataclasses import dataclass, field
from datetime import date

from app.progress import SetRecord, best_set, estimate_1rm, working_sets

# Rep ranges by training goal, used when a lift isn't in one of the user's templates.
GOAL_REP_RANGES: dict[str, tuple[int, int]] = {
    "strength": (3, 6),
    "muscle": (8, 12),
    "fat_loss": (10, 15),
    "general": (6, 10),
}
DEFAULT_TARGET_SETS = 3

# Smallest jump in weight: 2.5 kg plates, or 5 lb for people who train in pounds.
KG_INCREMENT = 2.5
LB_INCREMENT_KG = 2.268  # 5 lb in kg

STALL_WINDOW = 3  # "stalled" = no new best in the last 3 sessions of a lift
DELOAD = 0.9  # after a stall, drop to 90% and build back up
WINDOW_DAYS = 28  # the report looks at the last 4 weeks
# Hard sets per muscle per week below which we flag "low volume". 10 is a common target
# for muscle growth; other goals get a lower bar.
MIN_WEEKLY_SETS = {"muscle": 10, "strength": 6, "fat_loss": 6, "general": 6}
MAJOR_MUSCLES = ("chest", "back", "shoulders", "quads", "hamstrings", "glutes")


@dataclass(frozen=True)
class Session:
    """One exercise in one workout."""

    day: date
    sets: list[SetRecord]


@dataclass(frozen=True)
class ExerciseHistory:
    exercise_id: int
    name: str
    muscle_group: str
    equipment: str
    rep_low: int
    rep_high: int
    target_sets: int
    sessions: list[Session]  # oldest first


@dataclass(frozen=True)
class CoachInputs:
    """Everything the engine needs, already loaded from the database."""

    today: date
    goal: str
    units: str  # "kg" or "lb"
    days_per_week: int  # how often the user plans to train
    workout_days: list[date]  # one entry per workout in the window
    exercises: list[ExerciseHistory]
    pain_reported: bool = False  # a workout note mentioned pain or injury
    weight_7d_avg: float | None = None
    weight_7d_change: float | None = None


@dataclass(frozen=True)
class Target:
    """What to aim for next time on one exercise."""

    exercise_id: int
    exercise: str
    weight_kg: float | None  # None when there is no history yet
    reps: int
    sets: int
    rep_low: int
    rep_high: int
    reason: str  # start | add_weight | add_reps | build_up | deload

    @property
    def explanation(self) -> str:
        return EXPLANATIONS[self.reason].format(low=self.rep_low, high=self.rep_high)


EXPLANATIONS = {
    "start": "No history yet. Pick a weight you can lift for {high} reps with 2 to spare.",
    "add_weight": "You hit {high} reps on every set, so add weight and start again at {low}.",
    "add_reps": "Same weight, one more rep per set until every set reaches {high}.",
    "build_up": "Same weight. Build back up to at least {low} reps on every set.",
    "deload": "No new best in 3 sessions. Drop about 10% and build back up.",
}


@dataclass
class RulesReport:
    summary: str
    wins: list[str] = field(default_factory=list)
    concerns: list[str] = field(default_factory=list)
    plan: list[Target] = field(default_factory=list)


def increment_for(units: str, equipment: str) -> float:
    if equipment == "bodyweight":
        return 0.0  # progress by adding reps instead
    return LB_INCREMENT_KG if units == "lb" else KG_INCREMENT


def rep_range_for(goal: str) -> tuple[int, int]:
    return GOAL_REP_RANGES.get(goal, GOAL_REP_RANGES["general"])


def next_target(
    last_sets: list[SetRecord], rep_low: int, rep_high: int, increment: float
) -> tuple[float, int, str] | None:
    """Double progression. Returns (weight_kg, reps, reason) or None with no working sets.

    Work at the heaviest weight used last time. Once every set at that weight reaches the
    top of the rep range, add the smallest increment and go back to the bottom of the range.
    Until then, keep the weight and add a rep.
    """
    work = working_sets(last_sets)
    if not work:
        return None
    top_weight = max(s.weight_kg for s in work)
    reps_at_top = [s.reps for s in work if s.weight_kg == top_weight]
    fewest = min(reps_at_top)
    if increment == 0:  # bodyweight: just add a rep
        return top_weight, fewest + 1, "add_reps"
    if fewest >= rep_high:
        return round(top_weight + increment, 2), rep_low, "add_weight"
    if fewest < rep_low:
        return top_weight, rep_low, "build_up"
    return top_weight, fewest + 1, "add_reps"


def best_e1rm(session: Session) -> float:
    top = best_set(session.sets)
    return estimate_1rm(top.weight_kg, top.reps) if top else 0.0


def is_stalled(sessions: list[Session], window: int = STALL_WINDOW) -> bool:
    """True when the best estimated 1RM of the last `window` sessions is no higher than the
    best before them. Needs at least window + 1 sessions with working sets."""
    scores = [best_e1rm(s) for s in sessions if working_sets(s.sets)]
    if len(scores) <= window:
        return False
    return max(scores[-window:]) <= max(scores[:-window])


def target_for(history: ExerciseHistory, units: str) -> Target:
    def make(weight: float | None, reps: int, reason: str) -> Target:
        return Target(
            history.exercise_id, history.name, weight, reps, history.target_sets,
            history.rep_low, history.rep_high, reason,
        )  # fmt: skip

    done = [s for s in history.sessions if working_sets(s.sets)]
    if not done:
        return make(None, history.rep_high, "start")
    increment = increment_for(units, history.equipment)
    if is_stalled(done) and increment > 0:
        top = max(s.weight_kg for s in working_sets(done[-1].sets))
        return make(round_to(top * DELOAD, increment), history.rep_low, "deload")
    weight, reps, reason = next_target(done[-1].sets, history.rep_low, history.rep_high, increment)  # type: ignore[misc]  # not None: `done` only holds sessions with working sets
    return make(weight, reps, reason)


def round_to(weight: float, step: float) -> float:
    """Round down to a weight you can actually load (a multiple of the plate step)."""
    if step <= 0:
        return round(weight, 2)
    return round(int(weight / step) * step, 2)


def in_window(day: date, today: date, days: int = WINDOW_DAYS) -> bool:
    return 0 <= (today - day).days < days


def workouts_per_week(workout_days: list[date], today: date, weeks: int = 4) -> list[int]:
    """Workouts in each of the last `weeks` 7-day blocks ending today, oldest first."""
    counts = [0] * weeks
    for day in workout_days:
        age = (today - day).days
        if 0 <= age < weeks * 7:
            counts[weeks - 1 - age // 7] += 1
    return counts


def adherence(per_week: list[int], days_per_week: int) -> float:
    """Share of planned sessions done, 0 to 1. Extra sessions in one week don't make up
    for a missed week."""
    if days_per_week <= 0 or not per_week:
        return 0.0
    done = sum(min(count, days_per_week) for count in per_week)
    return round(done / (days_per_week * len(per_week)), 2)


def weekly_sets_by_muscle(exercises: list[ExerciseHistory], today: date) -> dict[str, float]:
    """Average working sets per week for each muscle group over the window."""
    totals: dict[str, int] = {}
    for history in exercises:
        for session in history.sessions:
            if in_window(session.day, today):
                totals[history.muscle_group] = totals.get(history.muscle_group, 0) + len(
                    working_sets(session.sets)
                )
    weeks = WINDOW_DAYS / 7
    return {muscle: round(count / weeks, 1) for muscle, count in sorted(totals.items())}


def low_volume_muscles(per_muscle: dict[str, float], goal: str) -> list[str]:
    minimum = MIN_WEEKLY_SETS.get(goal, 6)
    return [m for m in MAJOR_MUSCLES if per_muscle.get(m, 0) < minimum]


def new_records(exercises: list[ExerciseHistory], today: date) -> list[str]:
    """Lifts whose best estimated 1RM in the window beats everything before it."""
    names = []
    for history in exercises:
        before = [best_e1rm(s) for s in history.sessions if not in_window(s.day, today)]
        recent = [best_e1rm(s) for s in history.sessions if in_window(s.day, today)]
        if before and recent and max(recent) > max(before):
            names.append(history.name)
    return names


def build_rules_report(inputs: CoachInputs) -> tuple[dict, RulesReport]:
    """Run every rule and return (summary for the model, the rule-based report).

    The summary is small and has no free text from the user (no notes), so the model sees
    numbers only and nothing that could carry instructions into the prompt.
    """
    today = inputs.today
    per_week = workouts_per_week(inputs.workout_days, today)
    rate = adherence(per_week, inputs.days_per_week)
    per_muscle = weekly_sets_by_muscle(inputs.exercises, today)
    low = low_volume_muscles(per_muscle, inputs.goal) if sum(per_week) else []
    records = new_records(inputs.exercises, today)

    recent = [h for h in inputs.exercises if any(in_window(s.day, today) for s in h.sessions)]
    recent.sort(key=lambda h: h.sessions[-1].day, reverse=True)
    recent = recent[:10]
    plan = [target_for(h, inputs.units) for h in recent]
    stalled = [t.exercise for t in plan if t.reason == "deload"]

    wins, concerns = [], []
    total = sum(per_week)
    if total == 0:
        summary = "No workouts in the last 4 weeks. Log a session and the coach will plan the next."
        concerns.append("No workouts logged in the last 4 weeks.")
    else:
        summary = (
            f"{total} workout{'' if total == 1 else 's'} in the last 4 weeks, "
            f"{round(rate * 100)}% of your plan of "
            f"{inputs.days_per_week} a week."
        )
    if records:
        wins.append("New best estimated 1RM: " + ", ".join(records) + ".")
    if total and rate >= 0.8:
        wins.append("Great consistency: you did at least 80% of your planned sessions.")
    elif total and rate < 0.6:
        concerns.append("You did fewer than 60% of your planned sessions. Try a smaller plan.")
    if stalled:
        concerns.append("Stalled for 3 sessions: " + ", ".join(stalled) + ". Plan has a deload.")
    if low:
        concerns.append("Low weekly sets for: " + ", ".join(low) + ".")
    if inputs.pain_reported:
        concerns.append(PAIN_NOTICE)

    model_summary = {
        "goal": inputs.goal,
        "units": inputs.units,
        "planned_workouts_per_week": inputs.days_per_week,
        "workouts_per_week_last_4": per_week,
        "adherence": rate,
        "weekly_sets_by_muscle": per_muscle,
        "low_volume_muscles": low,
        "new_records": records,
        "pain_reported": inputs.pain_reported,
        "bodyweight_7d_avg_kg": inputs.weight_7d_avg,
        "bodyweight_7d_change_kg": inputs.weight_7d_change,
        "exercises": [
            {
                "exercise_id": t.exercise_id,
                "name": t.exercise,
                "last_session": describe_sets(h.sessions[-1].sets) if h.sessions else None,
                "stalled": t.reason == "deload",
                "next_target": {
                    "weight_kg": t.weight_kg,
                    "reps": t.reps,
                    "sets": t.sets,
                    "rep_range": [t.rep_low, t.rep_high],
                    "reason": t.reason,
                },  # fmt: skip
            }
            for t, h in zip(plan, recent, strict=True)
        ],
    }
    return model_summary, RulesReport(summary, wins, concerns, plan)


PAIN_NOTICE = (
    "A workout note mentions pain or an injury. Stop any lift that hurts and see a doctor "
    "or physiotherapist before training through it."
)
PAIN_WORDS = ("pain", "hurt", "injur", "strain", "sprain", "tweak", "pulled")


def mentions_pain(text: str) -> bool:
    lowered = text.lower()
    return any(word in lowered for word in PAIN_WORDS)


def describe_sets(sets: list[SetRecord]) -> str:
    """'80 kg x 8, 8, 7' style text of the working sets, for the model summary."""
    work = working_sets(sets)
    if not work:
        return ""
    top = max(s.weight_kg for s in work)
    reps = ", ".join(str(s.reps) for s in work if s.weight_kg == top)
    return f"{top:g} kg x {reps}"
