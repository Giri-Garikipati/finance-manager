"""Date maths for recurring payments, kept on its own so it is easy to test.

Everything here is done in Python, not SQL, so it behaves the same on SQLite and PostgreSQL.
"""

import calendar
from datetime import date, datetime, timedelta
from typing import Annotated
from zoneinfo import ZoneInfo

from fastapi import Depends

from app.config import settings


def today() -> date:
    """Today's date in your time zone (the TIMEZONE setting), not the server's.

    Render's servers run on UTC, 5.5 hours behind India, so the server's own clock
    would make a payment due on the 5th appear only at 5:30 am.
    """
    return datetime.now(ZoneInfo(settings.timezone)).date()


# Endpoints write `today: Today` to receive today's date. Because it is a dependency,
# tests can replace it with any date they like ("time travel").
Today = Annotated[date, Depends(today)]


def same_day_or_last(year: int, month: int, anchor_day: int) -> date:
    """anchor_day in that month, or the month's last day if the month is shorter."""
    last_day = calendar.monthrange(year, month)[1]
    return date(year, month, min(anchor_day, last_day))


def next_due(current: date, frequency: str, anchor_day: int) -> date:
    """The due date that comes after `current`.

    anchor_day is the day of the month the schedule started on, for example 31.
    It is passed in separately so a monthly payment goes 31 Jan, 28 Feb, 31 Mar,
    and never gets stuck on the 28th.
    """
    if frequency == "weekly":
        return current + timedelta(weeks=1)
    if frequency == "monthly":
        if current.month == 12:
            return same_day_or_last(current.year + 1, 1, anchor_day)
        return same_day_or_last(current.year, current.month + 1, anchor_day)
    if frequency == "yearly":
        return same_day_or_last(current.year + 1, current.month, anchor_day)
    raise ValueError(f"Unknown frequency: {frequency}")


def yearly_cost(amount_minor: int, frequency: str) -> int:
    """What a recurring payment costs in a year, exactly, in paise or cents."""
    times_per_year = {"weekly": 52, "monthly": 12, "yearly": 1}
    return amount_minor * times_per_year[frequency]


def monthly_cost(amount_minor: int, frequency: str) -> int:
    """The average cost per month: the yearly cost divided by 12, rounded to the nearest paisa."""
    return round_div(yearly_cost(amount_minor, frequency), 12)


def round_div(amount: int, parts: int) -> int:
    """Divide whole numbers and round to the nearest one (halves round up), with no floats."""
    return (amount * 2 + parts) // (parts * 2)
