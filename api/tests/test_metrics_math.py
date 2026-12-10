from datetime import date

from app.metrics import average, change, rolling_average


def d(day: int) -> date:
    return date(2026, 3, day)


def test_rolling_average_uses_last_seven_days() -> None:
    points = [(d(day), 80.0 + day) for day in range(1, 11)]  # 81, 82, ... 90

    result = dict(rolling_average(points))

    assert result[d(1)] == 81  # only one day so far
    assert result[d(7)] == 84  # mean of 81..87
    assert result[d(10)] == 87  # mean of 84..90, day 1-3 dropped out


def test_rolling_average_skips_missing_days() -> None:
    points = [(d(1), 80.0), (d(2), None), (d(3), 82.0)]

    assert rolling_average(points) == [(d(1), 80.0), (d(2), 80.0), (d(3), 81.0)]


def test_rolling_average_with_no_values() -> None:
    assert rolling_average([(d(1), None)]) == [(d(1), None)]
    assert rolling_average([]) == []


def test_average_and_change() -> None:
    assert average([7.0, None, 8.0]) == 7.5
    assert average([None]) is None
    assert change(80.5, 81.0) == -0.5
    assert change(None, 81.0) is None
