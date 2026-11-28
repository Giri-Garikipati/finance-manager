from types import SimpleNamespace

from app.rules import best_rule, matches, normalise


def rule(rule_id, text, category_type="expense"):
    """A stand-in for a CategoryRule: matching only needs these three things."""
    return SimpleNamespace(id=rule_id, match_text=text, category=SimpleNamespace(type=category_type))


def test_whole_words_only():
    assert matches("SWIGGY", "UPI-SWIGGY-ORDER")
    assert not matches("RENT", "CURRENT ACCOUNT CHARGES")
    assert not matches("JIO", "JIOHOTSTAR SUBSCRIPTION")


def test_capitals_and_punctuation_are_ignored():
    assert normalise("  UPI--Swiggy__Order ") == "upi swiggy order"
    assert matches("swiggy instamart", "UPI-SWIGGY-INSTAMART/BLR")


def test_the_longest_matching_rule_wins():
    rules = [rule(1, "SWIGGY"), rule(2, "SWIGGY INSTAMART")]

    assert best_rule(rules, "UPI-SWIGGY-INSTAMART", "expense").id == 2


def test_on_a_tie_the_older_rule_wins():
    rules = [rule(7, "RIDE"), rule(4, "UBER")]  # both 4 letters long

    assert best_rule(rules, "UBER RIDE 21 NOV", "expense").id == 4


def test_an_income_rule_does_not_apply_to_money_going_out():
    rules = [rule(1, "SALARY", category_type="income")]

    assert best_rule(rules, "SALARY ADVANCE REPAYMENT", "expense") is None
    assert best_rule(rules, "SALARY NOV ACME", "income").id == 1


def test_no_match_means_no_rule():
    assert best_rule([rule(1, "SWIGGY")], "UPI-CHAI POINT", "expense") is None
