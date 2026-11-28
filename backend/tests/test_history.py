def add(client, headers, **fields):
    """Add a fake Rs 100 expense on 15 Nov 2026, with any fields changed."""
    payload = {
        "type": "expense",
        "name": "Payment",
        "amount_minor": 10000,
        "currency": "INR",
        "transaction_date": "2026-11-15",
    }
    payload.update(fields)
    response = client.post("/transactions", json=payload, headers=headers)
    assert response.status_code == 201, response.json()


def names(client, headers, filters=""):
    """The names of the payments the history shows for these filters, sorted A to Z."""
    response = client.get(f"/transactions{filters}", headers=headers)
    return sorted(t["name"] for t in response.json())


def test_search_matches_name_merchant_or_note_ignoring_capitals(client, asha):
    add(client, asha, name="Swiggy dinner")
    add(client, asha, name="Biryani", merchant="SWIGGY")
    add(client, asha, name="Pizza", note="ordered on swiggy")
    add(client, asha, name="Taco", merchant="Street vendor")

    assert names(client, asha, "?search=Swiggy") == ["Biryani", "Pizza", "Swiggy dinner"]


def test_search_treats_percent_sign_as_plain_text(client, asha):
    add(client, asha, name="50% off shoes")
    add(client, asha, name="Shoes")

    assert names(client, asha, "?search=50%25") == ["50% off shoes"]  # %25 is how a URL writes %


def test_date_range(client, asha):
    add(client, asha, name="October rent", transaction_date="2026-10-02")
    add(client, asha, name="November rent", transaction_date="2026-11-02")
    add(client, asha, name="December rent", transaction_date="2026-12-02")

    assert names(client, asha, "?date_from=2026-11-01&date_to=2026-11-30") == ["November rent"]


def test_category_filter_includes_its_sub_categories(client, asha, category_id):
    food_id = category_id(asha, "Food & dining")
    add(client, asha, name="Food in general", category_id=food_id)
    add(client, asha, name="Taco", category_id=category_id(asha, "Street food", parent="Food & dining"))
    add(client, asha, name="Rent", category_id=category_id(asha, "Rent", parent="Housing"))

    assert names(client, asha, f"?category_id={food_id}") == ["Food in general", "Taco"]


def test_payment_method_filter(client, asha):
    add(client, asha, name="Taco", payment_method="cash")
    add(client, asha, name="Swiggy", payment_method="upi")
    add(client, asha, name="Not recorded")

    assert names(client, asha, "?payment_method=upi") == ["Swiggy"]


def test_tag_filter_ignores_capitals(client, asha):
    add(client, asha, name="Lunch", tags=["friends"])
    add(client, asha, name="Movie", tags=["friends", "weekend"])
    add(client, asha, name="Groceries", tags=["need"])

    assert names(client, asha, "?tag=Friends") == ["Lunch", "Movie"]


def test_type_filter(client, asha):
    add(client, asha, name="Salary", type="income")
    add(client, asha, name="Taco")

    assert names(client, asha, "?type=income") == ["Salary"]


def test_filters_combine(client, asha):
    add(client, asha, name="Taco", payment_method="cash", transaction_date="2026-11-27")
    add(client, asha, name="Chai", payment_method="cash", transaction_date="2026-10-03")
    add(client, asha, name="Swiggy", payment_method="upi", transaction_date="2026-11-18")

    assert names(client, asha, "?payment_method=cash&date_from=2026-11-01") == ["Taco"]
