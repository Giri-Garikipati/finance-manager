from datetime import date, datetime, timezone

from sqlalchemy import BigInteger, CheckConstraint, Date, DateTime, ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


def utc_now() -> datetime:
    """The current time in UTC. We always store UTC so SQLite and PostgreSQL agree."""
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    # Saved in lowercase. 320 characters is the longest an email address can be.
    email: Mapped[str] = mapped_column(String(320), unique=True, index=True)
    # The Argon2 hash of the password. The password itself is never stored.
    hashed_password: Mapped[str] = mapped_column(String(255))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)


class Transaction(Base):
    __tablename__ = "transactions"
    __table_args__ = (
        # The database itself refuses bad rows, even if a bug lets them past the API.
        CheckConstraint("amount_minor > 0", name="amount_minor_positive"),
        CheckConstraint("type IN ('income', 'expense')", name="type_income_or_expense"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    # Whose transaction this is. Must point to a real user.
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    type: Mapped[str] = mapped_column(String(7))  # "income" or "expense"
    # Money in minor units (paise, cents), never a float. Always above 0:
    # "type" says whether money came in or went out. BigInteger because
    # PostgreSQL's normal integer stops at about Rs 2.1 crore in paise.
    amount_minor: Mapped[int] = mapped_column(BigInteger)
    currency: Mapped[str] = mapped_column(String(3))  # "INR" or "EUR"
    transaction_date: Mapped[date] = mapped_column(Date)
    category: Mapped[str] = mapped_column(String(50))
    note: Mapped[str | None] = mapped_column(String(500))
    # For the Germany module (summer 2027). They exist now so that module
    # needs no migration, but stay empty in version 1.
    tax_tag: Mapped[str | None] = mapped_column(String(50))
    receipt_path: Mapped[str | None] = mapped_column(String(500))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now
    )
