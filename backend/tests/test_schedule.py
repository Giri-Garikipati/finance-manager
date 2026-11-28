from datetime import date

from app.schedule import monthly_cost, next_due, yearly_cost


def test_monthly_on_the_31st_uses_the_last_day_of_a_short_month():
    assert next_due(date(2027, 1, 31), "monthly", anchor_day=31) == date(2027, 2, 28)


def test_monthly_goes_back_to_the_31st_after_a_short_month():
    assert next_due(date(2027, 2, 28), "monthly", anchor_day=31) == date(2027, 3, 31)


def test_monthly_in_a_leap_year_uses_29_february():
    assert next_due(date(2028, 1, 31), "monthly", anchor_day=31) == date(2028, 2, 29)


def test_monthly_from_december_goes_to_january_next_year():
    assert next_due(date(2026, 12, 5), "monthly", anchor_day=5) == date(2027, 1, 5)


def test_yearly_on_29_february_uses_28_february_in_other_years():
    assert next_due(date(2028, 2, 29), "yearly", anchor_day=29) == date(2029, 2, 28)


def test_weekly_adds_seven_days():
    assert next_due(date(2026, 12, 29), "weekly", anchor_day=29) == date(2027, 1, 5)


def test_yearly_cost_is_exact():
    assert yearly_cost(19900, "monthly") == 238800  # Rs 199 x 12
    assert yearly_cost(10000, "weekly") == 520000  # Rs 100 x 52
    assert yearly_cost(350000, "yearly") == 350000  # Rs 3,500 once


def test_monthly_cost_rounds_to_the_nearest_paisa():
    assert monthly_cost(19900, "monthly") == 19900
    assert monthly_cost(10000, "weekly") == 43333  # Rs 433.333... -> Rs 433.33
    assert monthly_cost(350000, "yearly") == 29167  # Rs 291.666... -> Rs 291.67
