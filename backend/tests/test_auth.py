from datetime import timedelta

from app.security import create_access_token

# Fake test user. Never use real people's details in tests.
EMAIL = "asha.verma@example.com"
PASSWORD = "correct-horse-42"


def sign_up(client, email=EMAIL, password=PASSWORD):
    return client.post("/auth/signup", json={"email": email, "password": password})


def log_in(client, email=EMAIL, password=PASSWORD):
    # Login takes a form, not JSON, and the form field for the email is "username".
    return client.post("/auth/login", data={"username": email, "password": password})


def auth_header(token):
    return {"Authorization": f"Bearer {token}"}


# --- Sign-up ---


def test_signup_creates_user_without_returning_password(client):
    response = sign_up(client)

    assert response.status_code == 201
    body = response.json()
    assert body["email"] == EMAIL
    assert "id" in body
    assert "password" not in body
    assert "hashed_password" not in body


def test_signup_rejects_duplicate_email(client):
    sign_up(client)

    response = sign_up(client)

    assert response.status_code == 409


def test_signup_treats_email_capitals_as_the_same(client):
    first = sign_up(client, email="Asha.Verma@Example.com")

    second = sign_up(client, email="asha.verma@example.com")

    assert first.json()["email"] == "asha.verma@example.com"  # saved in lowercase
    assert second.status_code == 409


def test_signup_rejects_short_password(client):
    response = sign_up(client, password="short7!")  # 7 characters

    assert response.status_code == 422


def test_signup_rejects_invalid_email(client):
    response = sign_up(client, email="not-an-email")

    assert response.status_code == 422


# --- Login ---


def test_login_returns_token(client):
    sign_up(client)

    response = log_in(client)

    assert response.status_code == 200
    body = response.json()
    assert body["token_type"] == "bearer"
    assert body["access_token"]


def test_login_rejects_wrong_password(client):
    sign_up(client)

    response = log_in(client, password="wrong-horse-42")

    assert response.status_code == 401


def test_login_gives_same_error_for_unknown_email(client):
    sign_up(client)

    wrong_password = log_in(client, password="wrong-horse-42")
    unknown_email = log_in(client, email="ravi.kumar@example.com")

    assert unknown_email.status_code == 401
    assert unknown_email.json() == wrong_password.json()


def test_login_ignores_email_capitals(client):
    sign_up(client)

    response = log_in(client, email="ASHA.VERMA@EXAMPLE.COM")

    assert response.status_code == 200


# --- /auth/me ---


def test_me_returns_logged_in_user(client):
    sign_up(client)
    token = log_in(client).json()["access_token"]

    response = client.get("/auth/me", headers=auth_header(token))

    assert response.status_code == 200
    assert response.json()["email"] == EMAIL


def test_me_requires_token(client):
    response = client.get("/auth/me")

    assert response.status_code == 401


def test_me_rejects_fake_token(client):
    response = client.get("/auth/me", headers=auth_header("not-a-real-token"))

    assert response.status_code == 401


def test_me_rejects_expired_token(client):
    user_id = sign_up(client).json()["id"]
    expired_token = create_access_token(user_id, expires_delta=timedelta(minutes=-1))

    response = client.get("/auth/me", headers=auth_header(expired_token))

    assert response.status_code == 401
