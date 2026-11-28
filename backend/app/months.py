"""Month maths for the dashboard. Pure functions: no database, easy to test."""

import calendar
import re
from datetime import date

from app.schedule import round_div


def parse_month(text: str) -> tuple[int, int]:
    """ "2026-11" -> (2026, 11). Raises ValueError for anything else, like "2026-13"."""
    found = re.fullmatch(r"(\d{4})-(\d{2})", text)
    if found is None or not 1 <= int(found.group(2)) <= 12:
        raise ValueError(f"{text} isn't a month like 2026-11")
    return int(found.group(1)), int(found.group(2))


def month_key(year: int, month: int) -> str:
    """(2026, 11) -> "2026-11"."""
    return f"{year:04d}-{month:02d}"


def month_days(year: int, month: int) -> tuple[date, date]:
    """The first and last day of a month: (2028, 2) -> (1 Feb 2028, 29 Feb 2028)."""
    last_day = calendar.monthrange(year, month)[1]
    return date(year, month, 1), date(year, month, last_day)


def months_up_to(year: int, month: int, count: int) -> list[tuple[int, int]]:
    """The `count` months ending with this one, oldest first.

    (2027, 2) and 3 -> [(2026, 12), (2027, 1), (2027, 2)]
    """
    months = []
    for _ in range(count):
        months.append((year, month))
        year, month = (year - 1, 12) if month == 1 else (year, month - 1)
    return list(reversed(months))


def percent(part: int, whole: int) -> int | None:
    """part as a whole percent of whole, rounded to the nearest one.

    Worked out with whole numbers only (no floats). None if whole is 0 or less,
    because "a percentage of nothing" has no honest answer.
    """
    if whole <= 0:
        return None
    sign = -1 if part < 0 else 1
    return sign * round_div(abs(part) * 100, whole)
