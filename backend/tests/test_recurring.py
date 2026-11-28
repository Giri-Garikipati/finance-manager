from datetime import date

import pytest
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models import Transaction

# In these tests "today" is 28 Nov 2026 unless a test moves the clock.


def spotify(**changes):
    """A valid fake recurring payment: Rs 119 every month since 12 Sep 2026."""
    payload = {
        "type": "expense",
        "name": "Spotify Premium",
        "amount_minor": 11900,
        "currency": "INR",
        "merchant": "Spotify",
        "payment_method": "upi",
        "frequency": "monthly",
        "start_date": "2026-09-12",
    }
    payload.update(changes)
    return payload


def create(client, headers, **changes):
    return client.post("/recurring-payments", json=spotify(**changes), headers=headers)


def payments(client, headers):
    """All the user's payments, oldest first."""
    found = client.get("/transactions", headers=headers).json()
    return sorted(found, key=lambda t: t["transaction_date"])


def payment_dates(client, headers):
    return [t["transaction_date"] for t in payments(client, headers)]


def action(client, headers, recurring_id, name):
    return client.post(f"/recurring-payments/{recurring_id}/{name}", headers=headers)


# --- Catching up ---


def test_start_date_in_the_past_adds_the_missed_payments(client, asha):
    response = create(client, asha)

    assert response.status_code == 201
    assert response.json()["next_due_date"] == "2026-12-12"
    assert payment_dates(client, asha) == ["2026-09-12", "2026-10-12", "2026-11-12"]


def test_future_start_date_adds_nothing_yet(client, asha):
    create(client, asha, start_date="2026-12-05")

    assert payment_dates(client, asha) == []


def test_looking_again_adds_nothing_extra(client, asha):
    create(client, asha)
    payment_dates(client, asha)

    assert len(payment_dates(client, asha)) == 3


def test_next_payment_is_added_once_its_date_arrives(client, asha, clock):
    create(client, asha)

    clock.today = date(2026, 12, 12)

    assert payment_dates(client, asha)[-1] == "2026-12-12"
    assert len(payment_dates(client, asha)) == 4


def test_added_payments_copy_the_details_and_link_back(client, asha, category_id):
    music_id = category_id(asha, "Music streaming", parent="Subscriptions")
    recurring_id = create(client, asha, category_id=music_id).json()["id"]

    payment = payments(client, asha)[0]

    assert payment["name"] == "Spotify Premium"
    assert payment["amount_minor"] == 11900
    assert payment["merchant"] == "Spotify"
    assert payment["payment_method"] == "upi"
    assert payment["category"]["name"] == "Music streaming"
    assert payment["recurring_payment_id"] == recurring_id


def test_database_refuses_the_same_recurring_payment_twice_on_one_date(client, engine, asha):
    recurring_id = create(client, asha).json()["id"]  # already added 12 Nov

    with Session(engine) as db:
        db.add(
            Transaction(
                user_id=1, type="expense", name="Spotify Premium", amount_minor=11900, currency="INR",
                transaction_date=date(2026, 11, 12), recurring_payment_id=recurring_id,
            )
        )
        with pytest.raises(IntegrityError):
            db.commit()


def test_no_payments_after_the_end_date(client, asha):
    create(client, asha, end_date="2026-10-31")

    assert payment_dates(client, asha) == ["2026-09-12", "2026-10-12"]


# --- Pause, resume, cancel ---


def test_paused_adds_no_payments(client, asha, clock):
    recurring_id = create(client, asha).json()["id"]
    paused = action(client, asha, recurring_id, "pause")

    clock.today = date(2027, 1, 20)

    assert paused.json()["status"] == "paused"
    assert len(payment_dates(client, asha)) == 3


def test_pausing_first_adds_payments_that_were_already_due(client, asha, clock):
    recurring_id = create(client, asha).json()["id"]
    clock.today = date(2026, 12, 20)  # 12 Dec is due, but nobody has looked yet

    action(client, asha, recurring_id, "pause")

    assert payment_dates(client, asha)[-1] == "2026-12-12"


def test_resuming_skips_the_paused_months(client, asha, clock):
    recurring_id = create(client, asha).json()["id"]
    action(client, asha, recurring_id, "pause")
    clock.today = date(2027, 2, 1)

    resumed = action(client, asha, recurring_id, "resume")

    assert resumed.json()["status"] == "active"
    assert resumed.json()["next_due_date"] == "2027-02-12"
    assert payment_dates(client, asha) == ["2026-09-12", "2026-10-12", "2026-11-12"]


def test_cancel_is_final(client, asha, clock):
    recurring_id = create(client, asha).json()["id"]

    cancelled = action(client, asha, recurring_id, "cancel")
    resumed = action(client, asha, recurring_id, "resume")
    clock.today = date(2027, 1, 20)

    assert cancelled.json()["status"] == "cancelled"
    assert resumed.status_code == 409
    assert len(payment_dates(client, asha)) == 3


# --- Checks ---


@pytest.mark.parametrize(
    "changes",
    [
        {"end_date": "2026-09-01"},  # before the start date
        {"start_date": "2025-11-01"},  # more than a year ago
        {"frequency": "daily"},  # not weekly, monthly or yearly
    ],
)
def test_bad_schedules_are_refused(client, asha, changes):
    response = create(client, asha, **changes)

    assert response.status_code == 422


def test_category_rules_are_the_same_as_for_payments(client, asha, ravi, category_id):
    ravis_music_id = category_id(ravi, "Music streaming", parent="Subscriptions")
    salary_id = category_id(asha, "Salary", parent="Income")

    someone_elses = create(client, asha, category_id=ravis_music_id)
    wrong_type = create(client, asha, category_id=salary_id)

    assert someone_elses.status_code == 422
    assert wrong_type.status_code == 422


def test_other_users_recurring_payments_are_hidden(client, asha, ravi):
    recurring_id = create(client, asha).json()["id"]

    assert client.get(f"/recurring-payments/{recurring_id}", headers=ravi).status_code == 404
    assert action(client, ravi, recurring_id, "pause").status_code == 404
    assert client.get("/recurring-payments", headers=ravi).json() == []
    assert payment_dates(client, ravi) == []


# --- Editing and deleting ---


def test_a_new_price_applies_only_to_later_payments(client, asha, clock):
    recurring_id = create(client, asha).json()["id"]
    new_details = {"name": "Spotify Premium", "amount_minor": 13900, "merchant": "Spotify", "payment_method": "upi"}

    edited = client.put(f"/recurring-payments/{recurring_id}", json=new_details, headers=asha)
    clock.today = date(2026, 12, 12)

    assert edited.status_code == 200
    assert [t["amount_minor"] for t in payments(client, asha)] == [11900, 11900, 11900, 13900]


def test_deleting_keeps_its_past_payments(client, asha):
    recurring_id = create(client, asha).json()["id"]

    deleted = client.delete(f"/recurring-payments/{recurring_id}", headers=asha)
    left = payments(client, asha)

    assert deleted.status_code == 204
    assert len(left) == 3
    assert all(t["recurring_payment_id"] is None for t in left)


def test_a_deleted_payment_is_not_added_again(client, asha):
    create(client, asha)
    september = payments(client, asha)[0]

    client.delete(f"/transactions/{september['id']}", headers=asha)

    assert payment_dates(client, asha) == ["2026-10-12", "2026-11-12"]


# --- Subscriptions summary ---


def test_summary_totals_by_kind_and_currency(client, asha, category_id):
    video_id = category_id(asha, "Video streaming", parent="Subscriptions")
    music_id = category_id(asha, "Music streaming", parent="Subscriptions")
    create(client, asha, name="Netflix", amount_minor=19900, category_id=video_id, start_date="2026-12-05")
    create(client, asha, name="YouTube Premium", amount_minor=14900, category_id=video_id, start_date="2026-12-12")
    create(client, asha, category_id=music_id)
    create(client, asha, name="Duolingo Super", amount_minor=350000, frequency="yearly", start_date="2027-03-03")
    create(client, asha, name="Cloud storage", amount_minor=299, currency="EUR", start_date="2026-12-01")

    summary = {s["currency"]: s for s in client.get("/subscriptions/summary", headers=asha).json()}

    inr = summary["INR"]
    assert inr["count"] == 4
    assert inr["yearly_minor"] == (19900 + 14900 + 11900) * 12 + 350000  # exact
    assert inr["monthly_minor"] == 75867  # 910,400 paise a year / 12 = 75,866.67, rounded
    assert {k["kind"]: k["monthly_minor"] for k in inr["kinds"]} == {
        "Video streaming": 34800,
        "Uncategorised": 29167,
        "Music streaming": 11900,
    }
    assert summary["EUR"]["monthly_minor"] == 299  # euros are never added to rupees


def test_summary_leaves_out_paused_cancelled_and_income(client, asha):
    netflix_id = create(client, asha, name="Netflix").json()["id"]
    gym_id = create(client, asha, name="Gym").json()["id"]
    action(client, asha, netflix_id, "pause")
    action(client, asha, gym_id, "cancel")
    create(client, asha, type="income", name="Salary", amount_minor=4500000, start_date="2026-12-01")
    create(client, asha)  # Spotify, the only one that counts

    summary = client.get("/subscriptions/summary", headers=asha).json()

    assert len(summary) == 1
    assert summary[0]["count"] == 1
    assert summary[0]["monthly_minor"] == 11900
