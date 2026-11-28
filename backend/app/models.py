from datetime import date, datetime, timezone
from typing import Optional

from sqlalchemy import BigInteger, CheckConstraint, Date, DateTime, ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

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


class Category(Base):
    """A user's own category. A main category has no parent; a sub-category has one.

    Only two levels: a sub-category can't have sub-categories of its own.
    """

    __tablename__ = "categories"
    __table_args__ = (
        CheckConstraint("type IN ('income', 'expense')", name="type_income_or_expense"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    # Empty for a main category. The database refuses to delete a main category
    # that still has sub-categories pointing at it.
    parent_id: Mapped[int | None] = mapped_column(ForeignKey("categories.id"), index=True)
    name: Mapped[str] = mapped_column(String(50))
    type: Mapped[str] = mapped_column(String(7))  # "income" or "expense"

    # A category pointing at another category in the same table ("self-referencing").
    # remote_side=[id] tells SQLAlchemy which end is the parent.
    parent: Mapped[Optional["Category"]] = relationship(back_populates="sub_categories", remote_side=[id])
    sub_categories: Mapped[list["Category"]] = relationship(back_populates="parent", order_by="Category.id")

    @property
    def parent_name(self) -> str | None:
        return self.parent.name if self.parent else None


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
    # Which of the user's categories this is in. Empty means "Uncategorised".
    # If the category is deleted, the database empties this field (SET NULL)
    # instead of deleting the payment.
    category_id: Mapped[int | None] = mapped_column(
        ForeignKey("categories.id", ondelete="SET NULL"), index=True
    )
    note: Mapped[str | None] = mapped_column(String(500))
    # For the Germany module (summer 2027). They exist now so that module
    # needs no migration, but stay empty in version 1.
    tax_tag: Mapped[str | None] = mapped_column(String(50))
    receipt_path: Mapped[str | None] = mapped_column(String(500))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now
    )

    category: Mapped[Optional[Category]] = relationship()
