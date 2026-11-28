from pathlib import Path

SAMPLE = (Path(__file__).parent / "sample_statement.csv").read_bytes()  # 11 fake payments
HEADER = "Date,Description,Reference,Debit,Credit,Balance\n"


def upload(client, headers, content=SAMPLE, currency="INR", save=False):
    """Upload a statement. save=False is a preview (the default); save=True really imports."""
    url = "/imports/csv" if not save else "/imports/csv?dry_run=false"
    data = {} if currency is None else {"currency": currency}
    if isinstance(content, str):
        content = content.encode("utf-8")
    return client.post(url, files={"file": ("statement.csv", content, "text/csv")}, data=data, headers=headers)


def history(client, headers):
    return client.get("/transactions?limit=200", headers=headers).json()


def test_import_requires_login(client):
    response = upload(client, {})

    assert response.status_code == 401


def test_preview_saves_nothing(client, asha):
    response = upload(client, asha)

    assert response.status_code == 200
    body = response.json()
    assert body["dry_run"] is True
    assert (body["new"], body["duplicates"], body["errors"], body["imported"]) == (11, 0, 0, 0)
    assert history(client, asha) == []


def test_import_saves_the_new_lines(client, asha):
    body = upload(client, asha, save=True).json()

    payments = history(client, asha)
    swiggy = next(p for p in payments if p["name"] == "UPI-SWIGGY-ORDER")
    assert body["imported"] == 11
    assert len(payments) == 11
    assert swiggy["amount_minor"] == 34900
    assert swiggy["currency"] == "INR"
    assert swiggy["type"] == "expense"
    assert swiggy["transaction_date"] == "2026-11-02"
    assert swiggy["payment_method"] == "upi"
    assert swiggy["bank_description"] == "UPI-SWIGGY-ORDER"
    assert swiggy["category"]["name"] == "Food delivery"  # from the starter rule for SWIGGY


def test_importing_the_same_file_twice_adds_nothing(client, asha):
    upload(client, asha, save=True)

    body = upload(client, asha, save=True).json()

    assert (body["new"], body["duplicates"], body["imported"]) == (0, 11, 0)
    assert len(history(client, asha)) == 11


def test_an_overlapping_statement_adds_only_the_new_lines(client, asha):
    upload(client, asha, HEADER + "01/11/2026,A,REF-1,10.00,,\n02/11/2026,B,REF-2,20.00,,\n", save=True)

    body = upload(client, asha, HEADER + "02/11/2026,B,REF-2,20.00,,\n03/11/2026,C,REF-3,30.00,,\n", save=True).json()

    assert (body["new"], body["duplicates"]) == (1, 1)
    assert sorted(p["name"] for p in history(client, asha)) == ["A", "B", "C"]


def test_two_identical_lines_are_both_imported(client, asha):
    body = upload(client, asha, HEADER + "03/11/2026,UPI-CHAI POINT,,20.00,,\n" * 2, save=True).json()

    assert body["imported"] == 2


def test_another_users_import_is_not_a_duplicate_of_mine(client, asha, ravi):
    upload(client, asha, save=True)

    body = upload(client, ravi, save=True).json()

    assert body["imported"] == 11


def test_problem_lines_are_reported_and_skipped(client, asha):
    content = HEADER + "02/11/2026,UPI-SWIGGY-ORDER,UPI-9,349.00,,\n31/02/2026,UPI-METRO,UPI-1,500.00,,\n"

    body = upload(client, asha, content, save=True).json()

    assert (body["imported"], body["errors"]) == (1, 1)
    problem = body["lines"][1]
    assert (problem["line"], problem["status"]) == (3, "error")
    assert "31/02/2026" in problem["message"]


def test_currency_is_required_and_must_be_supported(client, asha):
    missing = upload(client, asha, currency=None)
    unsupported = upload(client, asha, currency="USD")

    assert missing.status_code == 422
    assert unsupported.status_code == 422


def test_a_file_over_2_mb_is_refused(client, asha):
    response = upload(client, asha, HEADER + "x" * (2 * 1024 * 1024 + 1))

    assert response.status_code == 413


def test_a_file_that_is_not_utf8_text_is_refused(client, asha):
    response = upload(client, asha, HEADER.encode("utf-16"))

    assert response.status_code == 422
    assert "CSV UTF-8" in response.json()["detail"]


def test_missing_columns_are_refused_with_their_names(client, asha):
    response = upload(client, asha, "Date,Narration\n01/11/2026,X\n")

    assert response.status_code == 422
    assert "Missing columns" in response.json()["detail"]


def test_imported_payments_work_with_the_history_filters(client, asha):
    upload(client, asha, save=True)

    response = client.get("/transactions?payment_method=debit_card", headers=asha)

    assert sorted(p["name"] for p in response.json()) == ["NETFLIX SUBSCRIPTION", "POS AMAZON PAY INDIA"]
