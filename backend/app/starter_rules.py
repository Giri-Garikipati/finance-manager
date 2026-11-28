"""The ready-made category rules every new account starts with.

Like the starter categories, this is only a starting point: each user can edit or
delete any rule, and add their own.
Each entry is (text to look for, main category, sub-category or None, merchant or None).
"""

from sqlalchemy.orm import Session

from app.models import Category, CategoryRule

STARTER_RULES = [
    ("SWIGGY", "Food & dining", "Food delivery", "Swiggy"),
    ("ZOMATO", "Food & dining", "Food delivery", "Zomato"),
    ("SWIGGY INSTAMART", "Food & dining", "Groceries", "Swiggy Instamart"),
    ("BLINKIT", "Food & dining", "Groceries", "Blinkit"),
    ("ZEPTO", "Food & dining", "Groceries", "Zepto"),
    ("BIGBASKET", "Food & dining", "Groceries", "BigBasket"),
    ("UBER", "Transport", "Auto & cab", "Uber"),
    ("OLA", "Transport", "Auto & cab", "Ola"),
    ("RAPIDO", "Transport", "Auto & cab", "Rapido"),
    ("IRCTC", "Transport", "Trains", "IRCTC"),
    ("NETFLIX", "Subscriptions", "Video streaming", "Netflix"),
    ("SPOTIFY", "Subscriptions", "Music streaming", "Spotify"),
    ("JIO", "Bills & utilities", "Mobile recharge", "Jio"),
    ("AIRTEL", "Bills & utilities", "Mobile recharge", "Airtel"),
    ("AMAZON", "Shopping", None, "Amazon"),
    ("SALARY", "Income", "Salary", None),
    ("INTEREST", "Income", "Interest", None),
    ("ATM", "Other", "Cash withdrawal", None),
    ("RENT", "Housing", "Rent", None),
]


def add_starter_rules(db: Session, user_id: int, categories: dict[tuple[str, str | None], Category]) -> None:
    """Add the starter rules for a new user. `categories` comes from add_starter_categories()."""
    for match_text, main, sub, merchant in STARTER_RULES:
        db.add(
            CategoryRule(
                user_id=user_id,
                match_text=match_text,
                category=categories[(main, sub)],
                merchant=merchant,
            )
        )
