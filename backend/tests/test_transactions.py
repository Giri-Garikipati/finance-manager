from datetime import date

import pytest
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models import Transaction


def swiggy_order(**changes):
    """A valid fake expense. Pass keyword arguments to change fields for one test."""
    payload = {
        "type": "expense",
        "name": "Swiggy dinner",
        "amount_minor": 24950,  # Rs 249.50
        "currency": "INR",
        "transaction_date": "2026-11-27",
        "note": "Swiggy dinner",
    }
    payload.update(changes)
    return payload


def add(client, headers, payload):
    return client.post("/transactions", json=payload, headers=headers)


# --- Adding ---


def test_add_returns_amount_in_paise(client, asha):
    response = add(client, asha, swiggy_order())

    assert response.status_code == 201
    body = response.json()
    assert body["amount_minor"] == 24950
    assert body["currency"] == "INR"
    assert body["type"] == "expense"
    assert body["transaction_date"] == "2026-11-27"


def test_add_requires_a_name(client, asha):
    payload = swiggy_order()
    del payload["name"]

    response = add(client, asha, payload)

    assert response.status_code == 422


def test_add_saves_merchant_and_payment_method(client, asha):
    response = add(client, asha, swiggy_order(merchant="Swiggy", payment_method="upi"))

    assert response.status_code == 201
    assert response.json()["merchant"] == "Swiggy"
    assert response.json()["payment_method"] == "upi"


def test_merchant_and_payment_method_are_optional(client, asha):
    response = add(client, asha, swiggy_order())

    assert response.json()["merchant"] is None
    assert response.json()["payment_method"] is None


def test_add_rejects_unknown_payment_method(client, asha):
    response = add(client, asha, swiggy_order(payment_method="bitcoin"))

    assert response.status_code == 422


def test_add_requires_login(client):
    response = add(client, {}, swiggy_order())

    assert response.status_code == 401


def test_add_requires_currency(client, asha):
    payload = swiggy_order()
    del payload["currency"]

    response = add(client, asha, payload)

    assert response.status_code == 422


def test_add_rejects_unsupported_currency(client, asha):
    response = add(client, asha, swiggy_order(currency="USD"))

    assert response.status_code == 422


# parametrize runs this one test three times, once for each bad amount.
@pytest.mark.parametrize("bad_amount", [0, -500, 249.5])
def test_add_rejects_amount_that_is_not_positive_whole_paise(client, asha, bad_amount):
    response = add(client, asha, swiggy_order(amount_minor=bad_amount))

    assert response.status_code == 422


def test_add_rejects_unknown_type(client, asha):
    response = add(client, asha, swiggy_order(type="transfer"))

    assert response.status_code == 422


def test_add_without_category_is_uncategorised(client, asha):
    response = add(client, asha, swiggy_order())

    assert response.status_code == 201
    assert response.json()["category"] is None  # shown as "Uncategorised"


def test_add_with_category_shows_its_name_and_parent(client, asha, category_id):
    street_food_id = category_id(asha, "Street food", parent="Food & dining")

    response = add(client, asha, swiggy_order(category_id=street_food_id))

    assert response.status_code == 201
    assert response.json()["category"] == {
        "id": street_food_id,
        "name": "Street food",
        "parent_name": "Food & dining",
    }


def test_add_with_someone_elses_category_is_refused(client, asha, ravi, category_id):
    ravis_category_id = category_id(ravi, "Food delivery", parent="Food & dining")

    response = add(client, asha, swiggy_order(category_id=ravis_category_id))

    assert response.status_code == 422


def test_expense_cannot_use_an_income_category(client, asha, category_id):
    salary_id = category_id(asha, "Salary", parent="Income")

    response = add(client, asha, swiggy_order(category_id=salary_id))

    assert response.status_code == 422


def test_add_leaves_tax_fields_empty(client, asha):
    response = add(client, asha, swiggy_order())

    assert response.json()["tax_tag"] is None
    assert response.json()["receipt_path"] is None


# --- Listing ---


def test_list_shows_only_my_transactions(client, asha, ravi):
    add(client, asha, swiggy_order(note="Asha's dinner"))
    add(client, ravi, swiggy_order(note="Ravi's dinner"))

    response = client.get("/transactions", headers=asha)

    notes = [t["note"] for t in response.json()]
    assert notes == ["Asha's dinner"]


def test_list_is_newest_first(client, asha):
    for day in ["2026-11-01", "2026-11-15", "2026-11-08"]:
        add(client, asha, swiggy_order(transaction_date=day))

    response = client.get("/transactions", headers=asha)

    dates = [t["transaction_date"] for t in response.json()]
    assert dates == ["2026-11-15", "2026-11-08", "2026-11-01"]


def test_list_shows_each_payments_category(client, asha, category_id):
    delivery_id = category_id(asha, "Food delivery", parent="Food & dining")
    add(client, asha, swiggy_order(category_id=delivery_id))
    add(client, asha, swiggy_order())

    response = client.get("/transactions", headers=asha)

    categories = [t["category"]["name"] if t["category"] else None for t in response.json()]
    assert sorted(categories, key=str) == ["Food delivery", None]


def test_list_limit_caps_results(client, asha):
    for _ in range(3):
        add(client, asha, swiggy_order())

    response = client.get("/transactions?limit=2", headers=asha)

    assert len(response.json()) == 2


# --- Viewing, editing, deleting ---


def test_edit_updates_my_transaction(client, asha):
    transaction_id = add(client, asha, swiggy_order()).json()["id"]

    response = client.put(
        f"/transactions/{transaction_id}",
        json=swiggy_order(amount_minor=30000, note="Dinner with Ravi"),
        headers=asha,
    )

    assert response.status_code == 200
    assert response.json()["amount_minor"] == 30000
    assert response.json()["note"] == "Dinner with Ravi"


def test_edit_uses_the_same_rules(client, asha):
    transaction_id = add(client, asha, swiggy_order()).json()["id"]

    response = client.put(
        f"/transactions/{transaction_id}", json=swiggy_order(amount_minor=0), headers=asha
    )

    assert response.status_code == 422


def test_delete_removes_my_transaction(client, asha):
    transaction_id = add(client, asha, swiggy_order()).json()["id"]

    deleted = client.delete(f"/transactions/{transaction_id}", headers=asha)
    afterwards = client.get(f"/transactions/{transaction_id}", headers=asha)

    assert deleted.status_code == 204
    assert afterwards.status_code == 404


def test_missing_transaction_gives_404(client, asha):
    response = client.get("/transactions/999", headers=asha)

    assert response.status_code == 404


def test_other_users_transaction_is_hidden_and_unchanged(client, asha, ravi):
    transaction_id = add(client, asha, swiggy_order()).json()["id"]
    url = f"/transactions/{transaction_id}"

    # Ravi tries to view, edit and delete Asha's transaction.
    viewed = client.get(url, headers=ravi)
    edited = client.put(url, json=swiggy_order(amount_minor=1), headers=ravi)
    deleted = client.delete(url, headers=ravi)

    assert viewed.status_code == 404
    assert edited.status_code == 404
    assert deleted.status_code == 404
    # Asha's transaction is still there, exactly as before.
    assert client.get(url, headers=asha).json()["amount_minor"] == 24950


# --- The database's own safety net ---


def fake_row(**changes):
    """A Transaction row written straight to the database, skipping the API's checks."""
    fields = {
        "user_id": 1,
        "type": "expense",
        "name": "Test payment",
        "amount_minor": 100,
        "currency": "INR",
        "transaction_date": date(2026, 11, 1),
    }
    fields.update(changes)
    return Transaction(**fields)


def test_database_refuses_transaction_for_missing_user(engine):
    with Session(engine) as db:
        db.add(fake_row(user_id=999))  # no user 999 exists

        with pytest.raises(IntegrityError):
            db.commit()


def test_database_refuses_zero_amount(client, engine, asha):
    with Session(engine) as db:
        db.add(fake_row(amount_minor=0))  # user 1 is Asha

        with pytest.raises(IntegrityError):
            db.commit()
