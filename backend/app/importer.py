"""Read a bank statement CSV into lines the app can import.

Pure functions: text in, results out. No database and no web code here,
so every rule can be tested with a few lines of text.
"""

import csv
import hashlib
import io
from dataclasses import dataclass, field
from datetime import date, datetime
from decimal import Decimal, InvalidOperation

# Your bank's column names and date format, kept in one place. If your real bank
# uses other names (for example "Narration" or "Withdrawal Amt."), change them here.
COLUMNS = {
    "date": "Date",
    "description": "Description",
    "reference": "Reference",  # optional: used to spot duplicates when present
    "debit": "Debit",  # money out
    "credit": "Credit",  # money in
}
REQUIRED = ("date", "description", "debit", "credit")
DATE_FORMAT = "%d/%m/%Y"  # day/month/year, for example 02/11/2026
MAX_LINES = 5000

# The start of the bank's text says how the money moved. Anything else is left empty.
METHOD_PREFIXES = [
    ("UPI", "upi"),
    ("NEFT", "bank_transfer"),
    ("IMPS", "bank_transfer"),
    ("RTGS", "bank_transfer"),
    ("POS", "debit_card"),
]


class ImportFileError(Exception):
    """A problem with the whole file, so none of its lines can be read."""


@dataclass
class StatementLine:
    """One line of the statement, read and checked."""

    line: int  # the line number in the file, so you can find it in Excel
    status: str  # "new" or "error"; the endpoint later marks some as "duplicate"
    message: str | None = None
    transaction_date: date | None = None
    type: str | None = None  # "income" or "expense"
    amount_minor: int | None = None
    description: str | None = None
    reference: str | None = None
    payment_method: str | None = None
    fingerprint: str | None = None
    # Filled in later by the category rules (step 7), not by the reader.
    category_name: str | None = None
    merchant: str | None = None
    tags: list[str] = field(default_factory=list)


def parse_amount(text: str) -> int:
    """ "1,249.50" -> 124950 paise. Uses Decimal, never float, so nothing is rounded by accident."""
    clean = text.replace(",", "").strip()
    try:
        value = Decimal(clean)
    except InvalidOperation:
        raise ValueError(f"The amount {text} isn't a number")
    if not value.is_finite():  # Decimal also accepts "NaN" and "Infinity"
        raise ValueError(f"The amount {text} isn't a number")
    if value <= 0:
        raise ValueError(f"The amount {text} must be above 0")
    paise = value * 100
    if paise != paise.to_integral_value():
        raise ValueError(f"The amount {text} has more than 2 decimal places")
    return int(paise)


def parse_date(text: str) -> date:
    try:
        return datetime.strptime(text.strip(), DATE_FORMAT).date()
    except ValueError:
        raise ValueError(f"The date {text} isn't a real date (expected day/month/year, like 02/11/2026)")


def guess_payment_method(description: str, reference: str) -> str | None:
    """Look at the start of the description, then the reference: "UPI-SWIGGY" -> "upi"."""
    for text in (description.upper(), reference.upper()):
        for prefix, method in METHOD_PREFIXES:
            if text.startswith(prefix):
                return method
    return None


def make_fingerprint(transaction_date: date, kind: str, amount_minor: int, key: str, occurrence: int) -> str:
    """A short code that identifies one statement line, so it is never imported twice.

    "occurrence" is 1 for the first identical line in a file, 2 for the second and so on,
    so two genuinely identical payments in one file both get imported.
    """
    raw = f"{transaction_date.isoformat()}|{kind}|{amount_minor}|{key}|{occurrence}"
    return hashlib.sha256(raw.encode()).hexdigest()


def read_header(cells: list[str]) -> dict[str, int] | None:
    """If this line holds the column names, return where each one is. Otherwise None."""
    names = [cell.strip().lower() for cell in cells]
    if COLUMNS["date"].lower() not in names:
        return None
    positions = {
        field: names.index(name.lower()) for field, name in COLUMNS.items() if name.lower() in names
    }
    missing = [COLUMNS[field] for field in REQUIRED if field not in positions]
    if missing:
        raise ImportFileError("Missing columns: " + ", ".join(missing))
    return positions


def parse_statement(text: str) -> list[StatementLine]:
    """Read the whole statement. Raises ImportFileError if the file can't be read at all."""
    reader = csv.reader(io.StringIO(text))

    # Skip the bank's account details until we reach the line with the column names.
    positions = None
    for cells in reader:
        positions = read_header(cells)
        if positions is not None:
            break
    if positions is None:
        raise ImportFileError(
            "Couldn't find the column names (Date, Description, Debit, Credit). "
            "Is this your bank's CSV statement?"
        )

    def cell(cells: list[str], field: str) -> str:
        index = positions.get(field)
        return cells[index].strip() if index is not None and index < len(cells) else ""

    lines = []
    seen: dict[tuple, int] = {}  # how many times each identical line has appeared so far
    for cells in reader:
        raw_date, debit, credit = cell(cells, "date"), cell(cells, "debit"), cell(cells, "credit")
        if not raw_date and not debit and not credit:
            continue  # an empty line, or a closing line like "Closing balance"
        if len(lines) >= MAX_LINES:
            raise ImportFileError(f"The file has more than {MAX_LINES} lines. Split it into smaller files.")
        lines.append(
            read_line(
                reader.line_num, raw_date, cell(cells, "description"), cell(cells, "reference"), debit, credit, seen
            )
        )
    return lines


def read_line(
    line: int, raw_date: str, description: str, reference: str, debit: str, credit: str, seen: dict[tuple, int]
) -> StatementLine:
    """Check one line. A problem becomes an "error" line with a message, not a crash."""
    try:
        transaction_date = parse_date(raw_date)
        if debit and credit:
            raise ValueError("Both Debit and Credit have an amount; only one should")
        if not debit and not credit:
            raise ValueError("Neither Debit nor Credit has an amount")
        kind = "expense" if debit else "income"
        amount_minor = parse_amount(debit or credit)
        if not description:
            raise ValueError("The description is empty")
    except ValueError as problem:
        return StatementLine(line=line, status="error", message=str(problem))

    # The reference identifies a line best. Without one, use the description
    # (in capitals, with extra spaces removed).
    key = reference.upper() if reference else " ".join(description.upper().split())
    identity = (transaction_date, kind, amount_minor, key)
    seen[identity] = seen.get(identity, 0) + 1

    return StatementLine(
        line=line,
        status="new",
        transaction_date=transaction_date,
        type=kind,
        amount_minor=amount_minor,
        description=description,
        reference=reference or None,
        payment_method=guess_payment_method(description, reference),
        fingerprint=make_fingerprint(transaction_date, kind, amount_minor, key, seen[identity]),
    )
