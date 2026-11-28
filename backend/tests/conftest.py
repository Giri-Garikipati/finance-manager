import os

# Tests must never use your real .env settings or database.
# Environment variables win over the .env file, so set safe test values
# before the app is imported below.
os.environ["DATABASE_URL"] = "sqlite://"  # in-memory; never used, because get_db is replaced below
os.environ["JWT_SECRET_KEY"] = "test-only-secret-key-0123456789abcdef"

from datetime import date  # noqa: E402
from types import SimpleNamespace  # noqa: E402

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy.orm import sessionmaker  # noqa: E402

from app.database import Base, get_db, make_engine  # noqa: E402
from app.main import app  # noqa: E402
from app.schedule import today  # noqa: E402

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
def clock():
    """The date the app thinks is "today" during a test: 28 Nov 2026 unless a test changes it.

    A test can "time travel" with: clock.today = date(2026, 12, 15)
    """
    return SimpleNamespace(today=date(2026, 11, 28))


@pytest.fixture
def client(engine, clock):
    """A test client whose requests use the test database and the test clock."""
    TestingSession = sessionmaker(bind=engine)

    def get_test_db():
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    # Every endpoint that asks for get_db now gets the test database instead,
    # and every endpoint that asks for today gets the test clock's date.
    app.dependency_overrides[get_db] = get_test_db
    app.dependency_overrides[today] = lambda: clock.today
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


@pytest.fixture
def category_id(client):
    """A function that looks up the id of one of a user's categories by name.

    category_id(asha, "Food & dining")                          -> a main category
    category_id(asha, "Street food", parent="Food & dining")    -> a sub-category
    """

    def find(headers, name, parent=None):
        for main in client.get("/categories", headers=headers).json():
            if parent is None and main["name"] == name:
                return main["id"]
            if main["name"] == parent:
                for sub in main["sub_categories"]:
                    if sub["name"] == name:
                        return sub["id"]
        raise AssertionError(f"No category called {name!r}")

    return find
