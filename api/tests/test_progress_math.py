from app.progress import (
    SetRecord,
    best_set,
    estimate_1rm,
    personal_records,
    record_breaks,
    volume_kg,
    working_sets,
)


def test_estimate_1rm_epley() -> None:
    assert estimate_1rm(100, 1) == 100
    assert estimate_1rm(100, 5) == 116.7  # 100 * (1 + 5/30)
    assert estimate_1rm(60, 10) == 80
    assert estimate_1rm(100, 0) == 0
    assert estimate_1rm(0, 10) == 0


def test_warmups_and_zero_rep_sets_are_not_working_sets() -> None:
    sets = [SetRecord(40, 10, is_warmup=True), SetRecord(100, 0), SetRecord(80, 5)]

    assert working_sets(sets) == [SetRecord(80, 5)]


def test_best_set_uses_estimated_1rm() -> None:
    # 100x5 (e1RM 116.7) beats 110x1 (110) even though 110 is heavier.
    sets = [SetRecord(110, 1), SetRecord(100, 5), SetRecord(140, 3, is_warmup=True)]

    assert best_set(sets) == SetRecord(100, 5)
    assert best_set([]) is None
    assert best_set([SetRecord(20, 10, is_warmup=True)]) is None


def test_volume_ignores_warmups() -> None:
    assert volume_kg([SetRecord(40, 10, is_warmup=True), SetRecord(80, 5), SetRecord(80, 5)]) == 800


def test_personal_records() -> None:
    session_one = [SetRecord(100, 5), SetRecord(100, 5)]
    session_two = [SetRecord(110, 2), SetRecord(60, 15), SetRecord(200, 1, is_warmup=True)]

    records = personal_records([session_one, session_two])

    assert records.heaviest_weight_kg == 110  # the 200 kg warm-up doesn't count
    assert records.best_estimated_1rm_kg == 117.3  # 110 * (1 + 2/30)
    assert records.most_reps == 15
    assert records.best_session_volume_kg == 1120  # session two: 110x2 + 60x15


def test_personal_records_with_no_data() -> None:
    records = personal_records([])

    assert records.heaviest_weight_kg is None
    assert records.best_estimated_1rm_kg is None


def test_record_breaks_skips_the_first_session_and_ties() -> None:
    sessions = [
        [SetRecord(100, 5)],  # starting point, not a record
        [SetRecord(100, 5)],  # a tie is not a record
        [SetRecord(60, 10, is_warmup=True)],  # warm-ups only: skipped
        [SetRecord(105, 5)],  # 122.5 beats 116.7
        [SetRecord(95, 5)],
        [SetRecord(110, 4)],  # 124.7 beats 122.5
    ]
    breaks = record_breaks(sessions)
    assert [(b.session_index, b.estimated_1rm_kg, b.previous_best_kg) for b in breaks] == [
        (3, 122.5, 116.7),
        (5, 124.7, 122.5),
    ]
    assert breaks[0].best == SetRecord(105, 5)


def test_record_breaks_with_no_data() -> None:
    assert record_breaks([]) == []
    assert record_breaks([[SetRecord(100, 5)]]) == []
