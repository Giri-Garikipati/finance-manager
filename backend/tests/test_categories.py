from app.starter_categories import STARTER_CATEGORIES


def get_categories(client, headers):
    return client.get("/categories", headers=headers).json()


def add_category(client, headers, name, type="expense", parent_id=None):
    payload = {"name": name, "type": type, "parent_id": parent_id}
    return client.post("/categories", json=payload, headers=headers)


def add_payment(client, headers, category_id):
    """Add a fake Rs 349 expense in the given category and return its id."""
    payload = {
        "type": "expense",
        "name": "Swiggy dinner",
        "amount_minor": 34900,
        "currency": "INR",
        "transaction_date": "2026-11-18",
        "category_id": category_id,
    }
    return client.post("/transactions", json=payload, headers=headers).json()["id"]


# --- The starter list ---


def test_categories_require_login(client):
    response = client.get("/categories")

    assert response.status_code == 401


def test_signup_creates_the_starter_categories(client, asha):
    categories = get_categories(client, asha)

    assert [c["name"] for c in categories] == [name for name, _, _ in STARTER_CATEGORIES]
    food = categories[0]
    assert "Street food" in [sub["name"] for sub in food["sub_categories"]]


def test_each_user_has_their_own_categories(client, asha, ravi, category_id):
    add_category(client, asha, "Pets")
    pets_id = category_id(asha, "Pets")

    ravis_names = [c["name"] for c in get_categories(client, ravi)]
    renamed_by_ravi = client.put(f"/categories/{pets_id}", json={"name": "Dogs"}, headers=ravi)

    assert "Pets" not in ravis_names
    assert renamed_by_ravi.status_code == 404


# --- Adding ---


def test_add_a_main_category(client, asha):
    response = add_category(client, asha, "Pets")

    assert response.status_code == 201
    assert response.json()["parent_id"] is None
    assert "Pets" in [c["name"] for c in get_categories(client, asha)]


def test_add_a_sub_category(client, asha, category_id):
    food_id = category_id(asha, "Food & dining")

    response = add_category(client, asha, "Momos", parent_id=food_id)

    assert response.status_code == 201
    assert category_id(asha, "Momos", parent="Food & dining") == response.json()["id"]


def test_sub_category_must_have_the_same_type_as_its_parent(client, asha, category_id):
    income_id = category_id(asha, "Income")

    response = add_category(client, asha, "Pocket money", type="expense", parent_id=income_id)

    assert response.status_code == 422


def test_sub_categories_cannot_have_sub_categories(client, asha, category_id):
    street_food_id = category_id(asha, "Street food", parent="Food & dining")

    response = add_category(client, asha, "Pani puri", parent_id=street_food_id)

    assert response.status_code == 422


def test_parent_must_be_one_of_my_categories(client, asha, ravi, category_id):
    ravis_food_id = category_id(ravi, "Food & dining")

    response = add_category(client, asha, "Momos", parent_id=ravis_food_id)

    assert response.status_code == 422


def test_same_name_twice_in_one_place_is_refused_ignoring_capitals(client, asha, category_id):
    food_id = category_id(asha, "Food & dining")

    duplicate_sub = add_category(client, asha, "street FOOD", parent_id=food_id)
    duplicate_main = add_category(client, asha, "food & dining")

    assert duplicate_sub.status_code == 409
    assert duplicate_main.status_code == 409


def test_same_name_in_different_places_is_allowed(client, asha, category_id):
    # "Gifts" is already in Family & friends; it can also go in Moving to Germany.
    germany_id = category_id(asha, "Moving to Germany")

    response = add_category(client, asha, "Gifts", parent_id=germany_id)

    assert response.status_code == 201


# --- Renaming and deleting ---


def test_rename_shows_on_existing_payments(client, asha, category_id):
    delivery_id = category_id(asha, "Food delivery", parent="Food & dining")
    payment_id = add_payment(client, asha, delivery_id)

    renamed = client.put(f"/categories/{delivery_id}", json={"name": "Takeaway"}, headers=asha)
    payment = client.get(f"/transactions/{payment_id}", headers=asha).json()

    assert renamed.status_code == 200
    assert payment["category"]["name"] == "Takeaway"


def test_rename_to_a_name_already_used_here_is_refused(client, asha, category_id):
    delivery_id = category_id(asha, "Food delivery", parent="Food & dining")

    response = client.put(f"/categories/{delivery_id}", json={"name": "Groceries"}, headers=asha)

    assert response.status_code == 409


def test_delete_makes_its_payments_uncategorised(client, asha, category_id):
    delivery_id = category_id(asha, "Food delivery", parent="Food & dining")
    payment_id = add_payment(client, asha, delivery_id)

    deleted = client.delete(f"/categories/{delivery_id}", headers=asha)
    payment = client.get(f"/transactions/{payment_id}", headers=asha).json()

    assert deleted.status_code == 204
    assert payment["category"] is None  # the payment is kept, now "Uncategorised"


def test_cannot_delete_a_category_that_still_has_sub_categories(client, asha, category_id):
    food_id = category_id(asha, "Food & dining")

    response = client.delete(f"/categories/{food_id}", headers=asha)

    assert response.status_code == 409
