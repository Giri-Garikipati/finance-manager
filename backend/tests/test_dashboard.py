from datetime import date

import pytest

# Fake amounts in paise. Expected totals below are added up from these in code, not by hand.
SALARY, FROM_HOME = 4500000, 3000000
LAPTOP, GROCERIES, SWIGGY, ZOMATO, LUNCH, TACO, FOOD_MARKET, CHAI = (
    5499000, 186000, 34900, 41250, 124000, 8000, 50000, 2000,
)
NOVEMBER_SPENT = LAPTOP + GROCERIES + SWIGGY + ZOMATO + LUNCH + TACO + FOOD_MARKET + CHAI
NOVEMBER_EARNED = SALARY + FROM_HOME
OCTOBER_SWIGGY = 55180


def pay(client, headers, name, amount, day="2026-11-15", type="expense", currency="INR", **extra):
    payload = {"type": type, "name": name, "amount_minor": amount, "currency": currency, "transaction_date": day}
    payload.update(extra)
    response = client.post("/transactions", json=payload, headers=headers)
    assert response.status_code == 201, response.json()


def dashboard(client, headers, path, **params):
    params.setdefault("currency", "INR")
    return client.get(f"/dashboard/{path}", params=params, headers=headers)


@pytest.fixture
def november(client, asha, ravi, category_id):
    """Asha's fake November 2026, plus payments that must NOT be counted in it."""
    def cat(name, parent):
        return category_id(asha, name, parent=parent)

    pay(client, asha, "Salary", SALARY, "2026-11-01", type="income", category_id=cat("Salary", "Income"))
    pay(client, asha, "Money from home", FROM_HOME, "2026-11-01", type="income")
    pay(client, asha, "Laptop", LAPTOP, category_id=cat("Electronics", "Shopping"),
        payment_method="credit_card", tags=["work", "big-purchase"])
    pay(client, asha, "Groceries", GROCERIES, category_id=cat("Groceries", "Food & dining"), payment_method="upi", tags=["need"])
    pay(client, asha, "Swiggy", SWIGGY, category_id=cat("Food delivery", "Food & dining"), payment_method="upi", tags=["late-night"])
    pay(client, asha, "Zomato", ZOMATO, category_id=cat("Food delivery", "Food & dining"), payment_method="upi")
    pay(client, asha, "Lunch and drinks", LUNCH, category_id=cat("Restaurants", "Food & dining"), payment_method="upi", tags=["friends"])
    pay(client, asha, "Taco", TACO, category_id=cat("Street food", "Food & dining"), payment_method="cash", tags=["snack"])
    pay(client, asha, "Food market", FOOD_MARKET, category_id=category_id(asha, "Food & dining"))  # the main category itself
    pay(client, asha, "Chai", CHAI)  # no category, no payment method

    # Not part of Asha's INR November:
    pay(client, asha, "October Swiggy", OCTOBER_SWIGGY, "2026-10-14", category_id=cat("Food delivery", "Food & dining"))
    pay(client, asha, "Coffee in Berlin", 350, currency="EUR")
    pay(client, ravi, "Ravi's rent", 1200000)


# --- Summary ---


def test_summary_adds_up_one_month_in_one_currency(client, asha, november):
    body = dashboard(client, asha, "summary", month="2026-11").json()

    assert body["month"] == "2026-11"
    assert body["earned_minor"] == NOVEMBER_EARNED
    assert body["spent_minor"] == NOVEMBER_SPENT  # no October, no euros, nothing of Ravi's
    assert body["saved_minor"] == NOVEMBER_EARNED - NOVEMBER_SPENT
    assert body["savings_rate_percent"] == 21  # 20.73% rounded
    assert (body["payments_in"], body["payments_out"]) == (2, 8)


def test_euros_are_counted_separately(client, asha, november):
    body = dashboard(client, asha, "summary", month="2026-11", currency="EUR").json()

    assert body["spent_minor"] == 350
    assert body["savings_rate_percent"] is None  # nothing earned in euros


def test_spending_more_than_you_earn_gives_a_negative_rate(client, asha):
    pay(client, asha, "Pocket money", 50000, type="income")
    pay(client, asha, "Concert", 100000)

    body = dashboard(client, asha, "summary", month="2026-11").json()

    assert body["saved_minor"] == -50000
    assert body["savings_rate_percent"] == -100


def test_the_default_month_is_this_month(client, asha):
    body = dashboard(client, asha, "summary").json()

    assert body["month"] == "2026-11"  # the test clock says 28 Nov 2026


def test_subscriptions_that_have_come_due_are_counted(client, asha, clock):
    clock.today = date(2026, 11, 1)
    netflix = {"type": "expense", "name": "Netflix", "amount_minor": 19900, "currency": "INR",
               "frequency": "monthly", "start_date": "2026-11-05"}
    client.post("/recurring-payments", json=netflix, headers=asha)  # nothing due yet on 1 Nov
    clock.today = date(2026, 11, 28)

    body = dashboard(client, asha, "summary", month="2026-11").json()

    assert body["spent_minor"] == 19900  # the 5 Nov payment was added by catch-up
    assert body["subscriptions_monthly_minor"] == 19900


# --- Spending by category ---


def test_spending_by_category(client, asha, november):
    body = dashboard(client, asha, "spending-by-category", month="2026-11").json()

    assert body["total_minor"] == NOVEMBER_SPENT
    names = [c["name"] for c in body["categories"]]
    assert names == ["Shopping", "Food & dining", "Uncategorised"]  # largest first

    food = body["categories"][1]
    assert food["total_minor"] == GROCERIES + SWIGGY + ZOMATO + LUNCH + TACO + FOOD_MARKET
    assert food["direct_minor"] == FOOD_MARKET
    assert [(s["name"], s["total_minor"]) for s in food["sub_categories"]] == [
        ("Groceries", GROCERIES),
        ("Restaurants", LUNCH),
        ("Food delivery", SWIGGY + ZOMATO),
        ("Street food", TACO),
    ]
    assert body["categories"][0]["share_percent"] == 92  # the laptop
    assert body["categories"][2]["total_minor"] == CHAI


def test_income_categories(client, asha, november):
    body = dashboard(client, asha, "spending-by-category", month="2026-11", type="income").json()

    assert body["total_minor"] == NOVEMBER_EARNED
    assert [(c["name"], c["total_minor"]) for c in body["categories"]] == [
        ("Income", SALARY),
        ("Uncategorised", FROM_HOME),
    ]


def test_a_deleted_categorys_payments_count_as_uncategorised(client, asha, november, category_id):
    client.delete(f"/categories/{category_id(asha, 'Street food', parent='Food & dining')}", headers=asha)

    body = dashboard(client, asha, "spending-by-category", month="2026-11").json()

    uncategorised = next(c for c in body["categories"] if c["name"] == "Uncategorised")
    assert uncategorised["total_minor"] == CHAI + TACO


# --- Spending by tag and by payment method ---


def test_spending_by_tag_counts_a_two_tag_payment_in_both(client, asha, november):
    body = dashboard(client, asha, "spending-by-tag", month="2026-11").json()

    totals = {item["label"]: item["total_minor"] for item in body["items"]}
    assert totals == {
        "work": LAPTOP,
        "big-purchase": LAPTOP,
        "need": GROCERIES,
        "friends": LUNCH,
        "late-night": SWIGGY,
        "snack": TACO,
    }
    assert body["items"][-1]["label"] == "snack"  # largest first
    assert body["total_minor"] == NOVEMBER_SPENT


def test_spending_by_payment_method(client, asha, november):
    body = dashboard(client, asha, "spending-by-payment-method", month="2026-11").json()

    assert [(item["label"], item["total_minor"], item["payments"]) for item in body["items"]] == [
        ("credit_card", LAPTOP, 1),
        ("upi", GROCERIES + SWIGGY + ZOMATO + LUNCH, 4),
        ("not_recorded", FOOD_MARKET + CHAI, 2),
        ("cash", TACO, 1),
    ]


# --- Trend ---


def test_trend_shows_each_month_with_zeros_for_empty_ones(client, asha, november):
    body = dashboard(client, asha, "trend", month="2026-11", months=6).json()

    assert [m["month"] for m in body["months"]] == ["2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11"]
    assert [m["spent_minor"] for m in body["months"]] == [0, 0, 0, 0, OCTOBER_SWIGGY, NOVEMBER_SPENT]
    assert body["months"][-1]["earned_minor"] == NOVEMBER_EARNED
    assert body["months"][-1]["saved_minor"] == NOVEMBER_EARNED - NOVEMBER_SPENT


def test_trend_is_at_most_24_months(client, asha):
    response = dashboard(client, asha, "trend", months=25)

    assert response.status_code == 422


# --- Checks ---


def test_currency_is_required(client, asha):
    response = client.get("/dashboard/summary", headers=asha)

    assert response.status_code == 422


@pytest.mark.parametrize("bad_month", ["2026-13", "2026-1", "november"])
def test_a_bad_month_is_refused(client, asha, bad_month):
    response = dashboard(client, asha, "summary", month=bad_month)

    assert response.status_code == 422


def test_the_dashboard_requires_login(client):
    response = client.get("/dashboard/summary", params={"currency": "INR"})

    assert response.status_code == 401
