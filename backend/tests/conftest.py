import os

# Tests must never use your real .env settings or database.
# Environment variables win over the .env file, so set safe test values
# before the app is imported below.
os.environ["DATABASE_URL"] = "sqlite://"  # in-memory; never used, because get_db is replaced below
os.environ["JWT_SECRET_KEY"] = "test-only-secret-key-0123456789abcdef"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import create_engine  # noqa: E402
from sqlalchemy.orm import sessionmaker  # noqa: E402

from app.database import Base, get_db  # noqa: E402
from app.main import app  # noqa: E402


@pytest.fixture
def client(tmp_path):
    """A test client whose requests use a brand-new, empty database file.

    pytest gives each test its own temporary folder (tmp_path), so tests
    can't affect each other or your real data.
    """
    engine = create_engine(
        f"sqlite:///{tmp_path / 'test.db'}",
        connect_args={"check_same_thread": False},
    )
    Base.metadata.create_all(engine)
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
    engine.dispose()
