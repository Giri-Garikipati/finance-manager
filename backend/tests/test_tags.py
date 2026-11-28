def payment(tags, name="Lunch and drinks"):
    """A valid fake expense with the given tags."""
    return {
        "type": "expense",
        "name": name,
        "amount_minor": 124000,
        "currency": "INR",
        "transaction_date": "2026-11-22",
        "tags": tags,
    }


def add(client, headers, tags):
    return client.post("/transactions", json=payment(tags), headers=headers)


def tag_counts(client, headers):
    """{tag name: how many payments use it} for this user."""
    return {t["name"]: t["payment_count"] for t in client.get("/tags", headers=headers).json()}


def tag_ids(client, headers):
    return {t["name"]: t["id"] for t in client.get("/tags", headers=headers).json()}


def test_tags_require_login(client):
    response = client.get("/tags")

    assert response.status_code == 401


def test_tags_are_saved_lowercase_trimmed_and_without_duplicates(client, asha):
    response = add(client, asha, ["Friends", " friends ", "Goa-Trip"])

    assert response.status_code == 201
    assert response.json()["tags"] == ["friends", "goa-trip"]


def test_using_a_tag_again_reuses_it(client, asha):
    add(client, asha, ["friends"])
    add(client, asha, ["Friends"])

    assert tag_counts(client, asha) == {"friends": 2}


def test_at_most_ten_tags_per_payment(client, asha):
    response = add(client, asha, [f"tag{i}" for i in range(11)])

    assert response.status_code == 422


def test_each_user_has_their_own_tags(client, asha, ravi):
    add(client, asha, ["friends"])
    add(client, ravi, ["cricket"])

    ravis_tag_id = tag_ids(client, ravi)["cricket"]
    renamed_by_asha = client.put(f"/tags/{ravis_tag_id}", json={"name": "ipl"}, headers=asha)

    assert tag_counts(client, asha) == {"friends": 1}
    assert renamed_by_asha.status_code == 404


def test_editing_a_payment_replaces_its_tags(client, asha):
    payment_id = add(client, asha, ["friends"]).json()["id"]

    response = client.put(f"/transactions/{payment_id}", json=payment(["family"]), headers=asha)

    assert response.json()["tags"] == ["family"]
    # A tag no payment uses any more stays until you delete it.
    assert tag_counts(client, asha) == {"family": 1, "friends": 0}


def test_renaming_a_tag_shows_on_its_payments(client, asha):
    payment_id = add(client, asha, ["goa"]).json()["id"]
    goa_id = tag_ids(client, asha)["goa"]

    renamed = client.put(f"/tags/{goa_id}", json={"name": "Goa-Trip-2026"}, headers=asha)
    shown = client.get(f"/transactions/{payment_id}", headers=asha).json()

    assert renamed.status_code == 200
    assert renamed.json()["name"] == "goa-trip-2026"
    assert shown["tags"] == ["goa-trip-2026"]


def test_renaming_a_tag_to_a_name_you_already_use_is_refused(client, asha):
    add(client, asha, ["friends", "family"])
    friends_id = tag_ids(client, asha)["friends"]

    response = client.put(f"/tags/{friends_id}", json={"name": "Family"}, headers=asha)

    assert response.status_code == 409


def test_deleting_a_tag_keeps_its_payments(client, asha):
    payment_id = add(client, asha, ["friends", "snack"]).json()["id"]
    friends_id = tag_ids(client, asha)["friends"]

    deleted = client.delete(f"/tags/{friends_id}", headers=asha)
    shown = client.get(f"/transactions/{payment_id}", headers=asha)

    assert deleted.status_code == 204
    assert shown.status_code == 200
    assert shown.json()["tags"] == ["snack"]
