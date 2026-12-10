"""Health metric math: rolling averages and simple trends. Pure functions, easy to test.

Daily bodyweight jumps around by a kilo or more with water and food, so the useful number is
the 7-day average: it shows the real direction without the day-to-day noise.
"""

from datetime import date, timedelta


def rolling_average(
    points: list[tuple[date, float | None]], window_days: int = 7
) -> list[tuple[date, float | None]]:
    """For each day, the average of the values logged in the window ending that day.

    Days with no value are skipped, so a missed weigh-in doesn't drag the average to zero.
    Returns None for a day when the window holds no values at all. Rounded to 0.01.
    """
    known = [(day, value) for day, value in points if value is not None]
    result = []
    for day, _ in points:
        start = day - timedelta(days=window_days - 1)
        in_window = [value for d, value in known if start <= d <= day]
        result.append((day, round(sum(in_window) / len(in_window), 2) if in_window else None))
    return result


def average(values: list[float | None]) -> float | None:
    present = [v for v in values if v is not None]
    return round(sum(present) / len(present), 2) if present else None


def change(current: float | None, previous: float | None) -> float | None:
    """current - previous, or None if either is missing."""
    if current is None or previous is None:
        return None
    return round(current - previous, 2)
