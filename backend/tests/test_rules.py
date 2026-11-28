from pathlib import Path

from app.starter_rules import STARTER_RULES

SAMPLE = (Path(__file__).parent / "sample_statement.csv").read_bytes()


def rules_by_text(client, headers):
    return {rule["match_text"]: rule for rule in client.get("/rules", headers=headers).json()}


def add_rule(client, headers, **fields):
    return client.post("/rules", json=fields, headers=headers)


def upload_sample(client, headers, save):
    url = "/imports/csv?dry_run=false" if save else "/imports/csv"
    files = {"file": ("statement.csv", SAMPLE, "text/csv")}
    return client.post(url, files=files, data={"currency": "INR"}, headers=headers)


def history_by_bank_text(client, headers):
    payments = client.get("/transactions?limit=200", headers=headers).json()
    return {p["bank_description"]: p for p in payments}


def add_payment(client, headers, **fields):
    payload = {"type": "expense", "amount_minor": 34900, "currency": "INR", "transaction_date": "2026-11-18"}
    payload.update(fields)
    return client.post("/transactions", json=payload, headers=headers)


# --- Managing rules ---


def test_rules_require_login(client):
    response = client.get("/rules")

    assert response.status_code == 401


def test_a_new_account_gets_the_starter_rules(client, asha):
    rules = rules_by_text(client, asha)

    assert len(rules) == len(STARTER_RULES)
    assert rules["SWIGGY"]["category"]["name"] == "Food delivery"
    assert rules["SWIGGY"]["category"]["parent_name"] == "Food & dining"
    assert rules["SWIGGY"]["merchant"] == "Swiggy"


def test_add_a_rule(client, asha, category_id):
    street_food_id = category_id(asha, "Street food", parent="Food & dining")

    response = add_rule(
        client, asha, match_text="chai point", category_id=street_food_id, merchant="Chai Point", tags=["Snack"]
    )

    assert response.status_code == 201
    body = response.json()
    assert body["category"]["name"] == "Street food"
    assert body["merchant"] == "Chai Point"
    assert body["tags"] == ["snack"]


def test_the_same_words_twice_are_refused(client, asha, category_id):
    groceries_id = category_id(asha, "Groceries", parent="Food & dining")

    same_capitals = add_rule(client, asha, match_text="swiggy", category_id=groceries_id)
    same_words = add_rule(client, asha, match_text="Swiggy-Instamart", category_id=groceries_id)

    assert same_capitals.status_code == 409
    assert same_words.status_code == 409


def test_text_without_letters_or_numbers_is_refused(client, asha, category_id):
    groceries_id = category_id(asha, "Groceries", parent="Food & dining")

    response = add_rule(client, asha, match_text="---", category_id=groceries_id)

    assert response.status_code == 422


def test_the_category_must_be_mine(client, asha, ravi, category_id):
    ravis_groceries_id = category_id(ravi, "Groceries", parent="Food & dining")

    response = add_rule(client, asha, match_text="dmart", category_id=ravis_groceries_id)

    assert response.status_code == 422


def test_other_users_rules_are_hidden(client, asha, ravi):
    ashas_rule_id = rules_by_text(client, asha)["SWIGGY"]["id"]

    edited = client.put(f"/rules/{ashas_rule_id}", json={"match_text": "x", "category_id": 1}, headers=ravi)
    deleted = client.delete(f"/rules/{ashas_rule_id}", headers=ravi)

    assert edited.status_code == 404
    assert deleted.status_code == 404


def test_edit_and_delete_a_rule(client, asha, category_id):
    amazon_rule_id = rules_by_text(client, asha)["AMAZON"]["id"]
    electronics_id = category_id(asha, "Electronics", parent="Shopping")

    edited = client.put(
        f"/rules/{amazon_rule_id}",
        json={"match_text": "AMAZON", "category_id": electronics_id, "merchant": "Amazon"},
        headers=asha,
    )
    deleted = client.delete(f"/rules/{amazon_rule_id}", headers=asha)

    assert edited.json()["category"]["name"] == "Electronics"
    assert deleted.status_code == 204
    assert "AMAZON" not in rules_by_text(client, asha)


def test_deleting_a_category_deletes_its_rules(client, asha, category_id):
    delivery_id = category_id(asha, "Food delivery", parent="Food & dining")

    client.delete(f"/categories/{delivery_id}", headers=asha)

    rules = rules_by_text(client, asha)
    assert "SWIGGY" not in rules
    assert "ZOMATO" not in rules


def test_match_names_the_winning_rule(client, asha):
    found = client.get("/rules/match", params={"text": "UPI-SWIGGY-INSTAMART"}, headers=asha).json()
    nothing = client.get("/rules/match", params={"text": "UPI-CHAI POINT"}, headers=asha).json()

    assert found["rule"]["match_text"] == "SWIGGY INSTAMART"
    assert nothing["rule"] is None


# --- Rules during a CSV import ---


def test_import_uses_the_rules(client, asha):
    upload_sample(client, asha, save=True)

    payments = history_by_bank_text(client, asha)

    assert payments["UPI-SWIGGY-ORDER"]["category"]["name"] == "Food delivery"
    assert payments["UPI-SWIGGY-ORDER"]["merchant"] == "Swiggy"
    assert payments["UPI-SWIGGY-INSTAMART"]["category"]["name"] == "Groceries"
    assert payments["SALARY NOV ACME TECH PVT LTD"]["category"]["name"] == "Salary"
    assert payments["UPI-CHAI POINT"]["category"] is None  # no rule matches


def test_the_preview_shows_the_category_each_line_would_get(client, asha):
    lines = upload_sample(client, asha, save=False).json()["lines"]

    by_text = {line["description"]: line for line in lines}
    assert by_text["UPI-ZOMATO-ORDER"]["category_name"] == "Food delivery"
    assert by_text["UPI-CHAI POINT"]["category_name"] is None


def test_a_rules_merchant_and_tags_are_added_on_import(client, asha, category_id):
    street_food_id = category_id(asha, "Street food", parent="Food & dining")
    add_rule(client, asha, match_text="chai point", category_id=street_food_id, merchant="Chai Point", tags=["snack"])

    upload_sample(client, asha, save=True)

    chai = [p for p in client.get("/transactions", headers=asha).json() if p["bank_description"] == "UPI-CHAI POINT"]
    assert len(chai) == 2
    assert all(p["merchant"] == "Chai Point" and p["tags"] == ["snack"] for p in chai)


# --- Applying rules to payments you already have ---


def test_apply_categorises_uncategorised_payments(client, asha, category_id):
    upload_sample(client, asha, save=True)  # the two chai lines stay uncategorised
    street_food_id = category_id(asha, "Street food", parent="Food & dining")
    add_rule(client, asha, match_text="chai point", category_id=street_food_id)

    response = client.post("/rules/apply", headers=asha)

    assert response.json() == {"updated": 2}
    assert history_by_bank_text(client, asha)["UPI-CHAI POINT"]["category"]["name"] == "Street food"


def test_apply_never_changes_a_category_you_chose(client, asha, category_id):
    cafes_id = category_id(asha, "Cafes & coffee", parent="Food & dining")
    payment_id = add_payment(client, asha, name="Swiggy coffee order", category_id=cafes_id).json()["id"]

    response = client.post("/rules/apply", headers=asha)

    assert response.json() == {"updated": 0}
    shown = client.get(f"/transactions/{payment_id}", headers=asha).json()
    assert shown["category"]["name"] == "Cafes & coffee"


def test_apply_matches_your_own_payments_by_name_and_keeps_your_merchant(client, asha):
    payment_id = add_payment(client, asha, name="Swiggy dinner", merchant="Biryani House").json()["id"]

    response = client.post("/rules/apply", headers=asha)

    shown = client.get(f"/transactions/{payment_id}", headers=asha).json()
    assert response.json() == {"updated": 1}
    assert shown["category"]["name"] == "Food delivery"
    assert shown["merchant"] == "Biryani House"  # not replaced by the rule's "Swiggy"
