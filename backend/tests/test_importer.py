from datetime import date
from pathlib import Path

import pytest

from app.importer import ImportFileError, parse_amount, parse_statement

SAMPLE = Path(__file__).parent / "sample_statement.csv"
HEADER = "Date,Description,Reference,Debit,Credit,Balance\n"  # line 1


def parse(lines):
    """Read a small statement: the header on line 1, then these lines from line 2."""
    return parse_statement(HEADER + lines)


def test_the_sample_statement_reads_correctly():
    lines = parse_statement(SAMPLE.read_text(encoding="utf-8"))

    assert len(lines) == 11
    assert all(line.status == "new" for line in lines)
    salary, swiggy = lines[0], lines[1]
    assert (salary.line, salary.type, salary.amount_minor) == (6, "income", 4500000)
    assert salary.transaction_date == date(2026, 11, 1)
    assert (swiggy.type, swiggy.amount_minor, swiggy.description) == ("expense", 34900, "UPI-SWIGGY-ORDER")


@pytest.mark.parametrize(
    "text, paise",
    [("45,000.00", 4500000), ("1,249.50", 124950), ("249.5", 24950), ("20", 2000)],
)
def test_amounts_become_exact_paise(text, paise):
    assert parse_amount(text) == paise


@pytest.mark.parametrize("text", ["12.345", "12,99.0x", "0", "-349.00", "NaN"])
def test_bad_amounts_are_refused(text):
    with pytest.raises(ValueError):
        parse_amount(text)


def test_an_impossible_date_is_a_problem_with_its_line_number():
    lines = parse(
        "31/02/2026,UPI-METRO CARD,UPI-1,500.00,,\n"  # line 2
        "05/11/2026,UPI-ZOMATO-ORDER,UPI-2,412.50,,\n"  # line 3
    )

    assert (lines[0].line, lines[0].status) == (2, "error")
    assert "31/02/2026" in lines[0].message
    assert (lines[1].line, lines[1].status) == (3, "new")


def test_a_bad_amount_is_a_problem_not_a_crash():
    lines = parse('07/11/2026,POS AMAZON,POS-3,"12,99.0x",,\n')

    assert lines[0].status == "error"
    assert "12,99.0x" in lines[0].message


@pytest.mark.parametrize("debit, credit", [("349.00", "349.00"), ("", "")])
def test_exactly_one_of_debit_and_credit_must_have_an_amount(debit, credit):
    lines = parse(f"02/11/2026,UPI-SWIGGY-ORDER,UPI-9,{debit},{credit},\n")

    assert lines[0].status == "error"


def test_lines_above_the_column_names_are_skipped():
    text = "ACME BANK\nAccount: XXXX1234\n" + HEADER + "02/11/2026,UPI-SWIGGY-ORDER,UPI-9,349.00,,\n"

    lines = parse_statement(text)

    assert len(lines) == 1
    assert lines[0].line == 4


def test_empty_and_closing_lines_are_skipped():
    lines = parse(
        "02/11/2026,UPI-SWIGGY-ORDER,UPI-9,349.00,,\n"
        "\n"
        ',Closing balance,,,,"31,444.50"\n'
    )

    assert len(lines) == 1


def test_missing_columns_are_named():
    with pytest.raises(ImportFileError, match="Description, Debit, Credit"):
        parse_statement("Date,Narration,Withdrawal Amt.,Deposit Amt.\n01/11/2026,X,1.00,\n")


@pytest.mark.parametrize("text", ["", "hello,world\n1,2\n"])
def test_a_file_without_column_names_is_refused(text):
    with pytest.raises(ImportFileError):
        parse_statement(text)


def test_column_names_ignore_capitals_and_spaces():
    lines = parse_statement(" DATE , description ,Reference, DEBIT,credit\n02/11/2026,UPI-SWIGGY-ORDER,UPI-9,349.00,\n")

    assert lines[0].status == "new"


def test_too_many_lines_are_refused():
    many = "02/11/2026,UPI-CHAI,,20.00,,\n" * 5001

    with pytest.raises(ImportFileError, match="more than 5000"):
        parse(many)


def test_payment_method_is_guessed_from_the_bank_text():
    lines = parse(
        "02/11/2026,UPI-SWIGGY-ORDER,UPI-9,349.00,,\n"
        "01/11/2026,SALARY NOV ACME,NEFT-N305260001,,45000.00,\n"
        "07/11/2026,POS AMAZON PAY INDIA,POS-1,1299.00,,\n"
        "10/11/2026,ATM CASH WITHDRAWAL,ATM-1,2000.00,,\n"
    )

    assert [line.payment_method for line in lines] == ["upi", "bank_transfer", "debit_card", None]


def test_the_same_line_always_gets_the_same_fingerprint():
    text = "02/11/2026,UPI-SWIGGY-ORDER,UPI-9,349.00,,\n"

    assert parse(text)[0].fingerprint == parse(text)[0].fingerprint


def test_two_identical_lines_in_one_file_get_different_fingerprints():
    lines = parse("03/11/2026,UPI-CHAI POINT,,20.00,,\n" * 2)

    assert [line.status for line in lines] == ["new", "new"]
    assert lines[0].fingerprint != lines[1].fingerprint
