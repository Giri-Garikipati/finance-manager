from app.security import hash_password, verify_password


def test_hash_is_not_the_password():
    hashed = hash_password("correct-horse-42")

    assert hashed != "correct-horse-42"


def test_correct_password_verifies():
    hashed = hash_password("correct-horse-42")

    assert verify_password("correct-horse-42", hashed)


def test_wrong_password_does_not_verify():
    hashed = hash_password("correct-horse-42")

    assert not verify_password("wrong-horse-42", hashed)
