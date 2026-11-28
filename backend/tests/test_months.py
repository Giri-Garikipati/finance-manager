from datetime import date

import pytest

from app.months import month_days, months_up_to, parse_month, percent


def test_parse_month():
    assert parse_month("2026-11") == (2026, 11)


@pytest.mark.parametrize("text", ["2026-13", "2026-00", "2026-1", "Nov 2026"])
def test_bad_months_are_refused(text):
    with pytest.raises(ValueError):
        parse_month(text)


def test_november_has_30_days():
    assert month_days(2026, 11) == (date(2026, 11, 1), date(2026, 11, 30))


def test_february_in_a_leap_year_has_29_days():
    assert month_days(2028, 2) == (date(2028, 2, 1), date(2028, 2, 29))


def test_the_six_months_up_to_november():
    assert months_up_to(2026, 11, 6) == [(2026, 6), (2026, 7), (2026, 8), (2026, 9), (2026, 10), (2026, 11)]


def test_months_before_february_cross_into_the_previous_year():
    assert months_up_to(2027, 2, 3) == [(2026, 12), (2027, 1), (2027, 2)]


def test_percent_rounds_to_a_whole_number():
    assert percent(1, 3) == 33  # 33.33...
    assert percent(2, 3) == 67  # 66.66...
    assert percent(1, 8) == 13  # 12.5 rounds up
    assert percent(-1, 8) == -13  # negative works the same way


def test_percent_of_nothing_is_none():
    assert percent(500, 0) is None
