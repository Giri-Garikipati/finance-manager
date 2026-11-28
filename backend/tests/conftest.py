import os

# Tests must never use your real .env settings or database.
# Environment variables win over the .env file, so set safe test values
# before the app is imported below.
os.environ["DATABASE_URL"] = "sqlite://"  # in-memory; never used, because get_db is replaced below
os.environ["JWT_SECRET_KEY"] = "test-only-secret-key-0123456789abcdef"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy.orm import sessionmaker  # noqa: E402

from app.database import Base, get_db, make_engine  # noqa: E402
from app.main import app  # noqa: E402

TEST_PASSWORD = "correct-horse-42"


@pytest.fixture
def engine(tmp_path):
    """A brand-new, empty database file for one test.

    pytest gives each test its own temporary folder (tmp_path), so tests
    can't affect each other or your real data.
    """
    engine = make_engine(f"sqlite:///{tmp_path / 'test.db'}")
    Base.metadata.create_all(engine)
    yield engine
    engine.dispose()


@pytest.fixture
def client(engine):
    """A test client whose requests use the test database."""
    TestingSession = sessionmaker(bind=engine)

    def get_test_db():
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    # Every endpoint that asks for get_db now gets the test database instead.
    app.dependency_overrides[get_db] = get_test_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


def log_in_as(client, email):
    """Sign up a fake user, log them in, and return their Authorization header."""
    client.post("/auth/signup", json={"email": email, "password": TEST_PASSWORD})
    login = client.post("/auth/login", data={"username": email, "password": TEST_PASSWORD})
    return {"Authorization": f"Bearer {login.json()['access_token']}"}


@pytest.fixture
def asha(client):
    """Headers for a logged-in fake user, Asha."""
    return log_in_as(client, "asha.verma@example.com")


@pytest.fixture
def ravi(client):
    """Headers for a second logged-in fake user, Ravi."""
    return log_in_as(client, "ravi.kumar@example.com")
