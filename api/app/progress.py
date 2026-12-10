"""Progress math: estimated one-rep max and personal records. Pure functions, no database,
so they are easy to test and reuse (the AI coach builds on them in Milestone 5)."""

from dataclasses import dataclass


@dataclass(frozen=True)
class SetRecord:
    weight_kg: float
    reps: int
    is_warmup: bool = False


def estimate_1rm(weight_kg: float, reps: int) -> float:
    """Epley formula: weight x (1 + reps / 30). A single rep is its own 1RM.

    It is an estimate, and gets less reliable above about 10 reps, which is why the app
    labels it "estimated". Rounded to 0.1 kg.
    """
    if reps <= 0 or weight_kg <= 0:
        return 0.0
    if reps == 1:
        return round(weight_kg, 1)
    return round(weight_kg * (1 + reps / 30), 1)


def working_sets(sets: list[SetRecord]) -> list[SetRecord]:
    """Warm-ups don't count towards records or volume."""
    return [s for s in sets if not s.is_warmup and s.reps > 0]


def best_set(sets: list[SetRecord]) -> SetRecord | None:
    """The set with the highest estimated 1RM; ties go to the heavier weight."""
    candidates = working_sets(sets)
    if not candidates:
        return None
    return max(candidates, key=lambda s: (estimate_1rm(s.weight_kg, s.reps), s.weight_kg))


def volume_kg(sets: list[SetRecord]) -> float:
    """Total weight moved: sum of weight x reps over working sets."""
    return round(sum(s.weight_kg * s.reps for s in working_sets(sets)), 1)


@dataclass(frozen=True)
class PersonalRecords:
    heaviest_weight_kg: float | None
    best_estimated_1rm_kg: float | None
    most_reps: int | None
    best_session_volume_kg: float | None


def personal_records(sessions: list[list[SetRecord]]) -> PersonalRecords:
    """Records across sessions, where each session is the list of sets for one exercise."""
    all_sets = working_sets([s for session in sessions for s in session])
    if not all_sets:
        return PersonalRecords(None, None, None, None)
    return PersonalRecords(
        heaviest_weight_kg=max(s.weight_kg for s in all_sets),
        best_estimated_1rm_kg=max(estimate_1rm(s.weight_kg, s.reps) for s in all_sets),
        most_reps=max(s.reps for s in all_sets),
        best_session_volume_kg=max(volume_kg(session) for session in sessions),
    )


@dataclass(frozen=True)
class RecordBreak:
    """A session whose best estimated 1RM beat every earlier session of the same exercise."""

    session_index: int
    best: SetRecord
    estimated_1rm_kg: float
    previous_best_kg: float


def record_breaks(sessions: list[list[SetRecord]]) -> list[RecordBreak]:
    """Walk sessions oldest first and return each one that set a new estimated-1RM record.

    The first session is only a starting point, not a record, so a brand-new lift doesn't
    flood the "recent records" list. Sessions with only warm-ups are skipped.
    """
    breaks: list[RecordBreak] = []
    best_so_far: float | None = None
    for i, sets in enumerate(sessions):
        top = best_set(sets)
        if top is None:
            continue
        e1rm = estimate_1rm(top.weight_kg, top.reps)
        if best_so_far is not None and e1rm > best_so_far:
            breaks.append(RecordBreak(i, top, e1rm, best_so_far))
        best_so_far = e1rm if best_so_far is None else max(best_so_far, e1rm)
    return breaks
