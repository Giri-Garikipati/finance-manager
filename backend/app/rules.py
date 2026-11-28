"""Matching payments to category rules: text in, the winning rule out.

No database code here, so every matching rule can be tested on plain text,
and it behaves the same on SQLite and PostgreSQL.
"""

import re


def normalise(text: str) -> str:
    """ "UPI-Swiggy__ORDER" -> "upi swiggy order".

    Lowercase (casefold, which also handles letters like the German ß), and anything
    that isn't a letter or a digit becomes a space between words.
    """
    return " ".join(part for part in re.split(r"[\W_]+", text.casefold()) if part)


def matches(rule_text: str, payment_text: str) -> bool:
    """Whole words only: "rent" matches "UPI-RENT NOV" but not "CURRENT ACCOUNT"."""
    rule = normalise(rule_text)
    return bool(rule) and f" {rule} " in f" {normalise(payment_text)} "


def best_rule(rules, payment_text: str, payment_type: str):
    """The rule to use for a payment, or None if no rule fits.

    Only rules whose category has the payment's type count: the SALARY rule points to an
    income category, so it never touches money going out. Of the rules that match, the
    longest one wins because it is the most specific ("swiggy instamart" beats "swiggy").
    On a tie, the oldest rule (lowest id) wins.
    """
    candidates = [
        rule
        for rule in rules
        if rule.category.type == payment_type and matches(rule.match_text, payment_text)
    ]
    if not candidates:
        return None
    return min(candidates, key=lambda rule: (-len(normalise(rule.match_text)), rule.id))


def apply_rule(payment, rule) -> None:
    """Fill a payment in from a rule, without undoing anything the user chose.

    The category is set (callers only pass payments that have none), the merchant only if
    it's empty, and the rule's tags are added to any tags the payment already has.
    """
    payment.category_id = rule.category_id
    if not payment.merchant and rule.merchant:
        payment.merchant = rule.merchant
    for tag in rule.tags:
        if tag not in payment.tags:
            payment.tags.append(tag)
