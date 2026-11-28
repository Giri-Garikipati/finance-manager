from collections.abc import Iterator
from typing import Annotated

from fastapi import Depends
from sqlalchemy import Engine, MetaData, create_engine, event
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config import settings


def make_engine(database_url: str) -> Engine:
    """Create a database engine, with the extra settings SQLite needs.

    PostgreSQL needs none of this: it already works across threads and always
    checks foreign keys. The tests use this function too, so they behave like the app.
    """
    if not database_url.startswith("sqlite"):
        return create_engine(database_url)

    # FastAPI may use a connection in a different thread from the one that
    # opened it, and SQLite refuses that by default.
    engine = create_engine(database_url, connect_args={"check_same_thread": False})

    # SQLite ignores foreign keys unless they're switched on for every connection.
    @event.listens_for(engine, "connect")
    def turn_on_foreign_keys(dbapi_connection, connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys = ON")
        cursor.close()

    return engine


engine = make_engine(settings.database_url)
SessionLocal = sessionmaker(bind=engine)

# Gives every index and constraint a predictable name, so later migrations can
# find and change them. SQLite's batch mode needs these names to alter tables.
NAMING_CONVENTION = {
    "ix": "ix_%(column_0_label)s",
    "uq": "uq_%(table_name)s_%(column_0_name)s",
    "ck": "ck_%(table_name)s_%(constraint_name)s",
    "fk": "fk_%(table_name)s_%(column_0_name)s_%(referred_table_name)s",
    "pk": "pk_%(table_name)s",
}


class Base(DeclarativeBase):
    """Parent class for every database table."""

    metadata = MetaData(naming_convention=NAMING_CONVENTION)


def get_db() -> Iterator[Session]:
    """Open a database session for one request, and always close it afterwards."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


# Endpoints write `db: SessionDep` to receive a session.
SessionDep = Annotated[Session, Depends(get_db)]
