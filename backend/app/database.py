from collections.abc import Iterator
from typing import Annotated

from fastapi import Depends
from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config import settings

# SQLite only: FastAPI may use a connection in a different thread from the one
# that opened it, and SQLite refuses that by default. PostgreSQL doesn't need this.
connect_args = {}
if settings.database_url.startswith("sqlite"):
    connect_args = {"check_same_thread": False}

engine = create_engine(settings.database_url, connect_args=connect_args)
SessionLocal = sessionmaker(bind=engine)


class Base(DeclarativeBase):
    """Parent class for every database table."""


def get_db() -> Iterator[Session]:
    """Open a database session for one request, and always close it afterwards."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


# Endpoints write `db: SessionDep` to receive a session.
SessionDep = Annotated[Session, Depends(get_db)]
