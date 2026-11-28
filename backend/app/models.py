from datetime import date, datetime, timezone
from typing import Optional

from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    Column,
    Date,
    DateTime,
    ForeignKey,
    Index,
    String,
    Table,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base
from app.schedule import monthly_cost, yearly_cost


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


class Tag(Base):
    """A free label like "friends" or "goa-trip". A payment can have many tags."""

    __tablename__ = "tags"
    # The same user can't have two tags with the same name.
    __table_args__ = (UniqueConstraint("user_id", "name"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    name: Mapped[str] = mapped_column(String(30))  # always saved in lowercase


# The link table between payments and tags: one row per "this payment has this tag".
# It has no class of its own because it only holds the two ids. If a payment or a
# tag is deleted, the database deletes its link rows too (ON DELETE CASCADE).
transaction_tags = Table(
    "transaction_tags",
    Base.metadata,
    Column("transaction_id", ForeignKey("transactions.id", ondelete="CASCADE"), primary_key=True),
    Column("tag_id", ForeignKey("tags.id", ondelete="CASCADE"), primary_key=True),
)

# The payment methods the app knows. Stored as these short codes, which never change;
# the screen can show nicer labels. Kept only here (no database rule), so adding one
# later, for example Girocard or PayPal in Germany, is a one-line change.
PAYMENT_METHODS = (
    "cash",
    "upi",
    "debit_card",
    "credit_card",
    "net_banking",
    "bank_transfer",
    "wallet",
    "pay_later",
)


class Transaction(Base):
    __tablename__ = "transactions"
    __table_args__ = (
        # The database itself refuses bad rows, even if a bug lets them past the API.
        CheckConstraint("amount_minor > 0", name="amount_minor_positive"),
        CheckConstraint("type IN ('income', 'expense')", name="type_income_or_expense"),
        # A recurring payment can add only one payment per date, even if two requests
        # catch up at the same moment. (Empty values don't clash, so one-off payments
        # are never affected.)
        UniqueConstraint("recurring_payment_id", "transaction_date"),
        # The same bank statement line can't be imported twice for one user.
        UniqueConstraint("user_id", "import_fingerprint"),
        # Lets the database jump straight to one user's payments in a date range,
        # like a book's index, so monthly totals stay fast with years of data.
        Index("ix_transactions_user_id_transaction_date", "user_id", "transaction_date"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    # Whose transaction this is. Must point to a real user.
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    type: Mapped[str] = mapped_column(String(7))  # "income" or "expense"
    name: Mapped[str] = mapped_column(String(100))  # what you call it, for example "Taco"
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
    merchant: Mapped[str | None] = mapped_column(String(100))  # where you paid
    payment_method: Mapped[str | None] = mapped_column(String(20))  # one of PAYMENT_METHODS
    note: Mapped[str | None] = mapped_column(String(500))
    # For the Germany module (summer 2027). They exist now so that module
    # needs no migration, but stay empty in version 1.
    tax_tag: Mapped[str | None] = mapped_column(String(50))
    receipt_path: Mapped[str | None] = mapped_column(String(500))
    # Which recurring payment added this one automatically. Empty for one-off payments,
    # and emptied (not deleted) if the recurring payment is deleted.
    recurring_payment_id: Mapped[int | None] = mapped_column(
        ForeignKey("recurring_payments.id", ondelete="SET NULL")
    )
    # Only for payments imported from a bank statement: the bank's original text
    # (step 7's rules read it), and a code that identifies the statement line.
    bank_description: Mapped[str | None] = mapped_column(String(255))
    import_fingerprint: Mapped[str | None] = mapped_column(String(64))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now
    )

    category: Mapped[Optional[Category]] = relationship()
    # Many-to-many: SQLAlchemy reads and writes the link table for us.
    tags: Mapped[list[Tag]] = relationship(secondary=transaction_tags, order_by=Tag.name)

    @property
    def tag_names(self) -> list[str]:
        return [tag.name for tag in self.tags]


class RecurringPayment(Base):
    """A payment that repeats, like Netflix every month.

    It is a template: the app adds a real payment (a Transaction) each time one is due.
    """

    __tablename__ = "recurring_payments"
    __table_args__ = (
        CheckConstraint("amount_minor > 0", name="amount_minor_positive"),
        CheckConstraint("type IN ('income', 'expense')", name="type_income_or_expense"),
        CheckConstraint("frequency IN ('weekly', 'monthly', 'yearly')", name="frequency_known"),
        CheckConstraint("status IN ('active', 'paused', 'cancelled')", name="status_known"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    # What each added payment will look like:
    type: Mapped[str] = mapped_column(String(7))
    name: Mapped[str] = mapped_column(String(100))
    amount_minor: Mapped[int] = mapped_column(BigInteger)
    currency: Mapped[str] = mapped_column(String(3))
    category_id: Mapped[int | None] = mapped_column(
        ForeignKey("categories.id", ondelete="SET NULL"), index=True
    )
    merchant: Mapped[str | None] = mapped_column(String(100))
    payment_method: Mapped[str | None] = mapped_column(String(20))
    # The schedule:
    frequency: Mapped[str] = mapped_column(String(7))  # "weekly", "monthly" or "yearly"
    start_date: Mapped[date] = mapped_column(Date)  # the first payment; its day is the "anchor day"
    end_date: Mapped[date | None] = mapped_column(Date)  # no payments after this, if set
    # The next payment the app should add. Moving this forward each time a payment
    # is added is what stops the same payment from being added twice.
    next_due_date: Mapped[date] = mapped_column(Date)
    status: Mapped[str] = mapped_column(String(9), default="active")  # "active", "paused" or "cancelled"
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)

    category: Mapped[Optional[Category]] = relationship()

    @property
    def yearly_cost_minor(self) -> int:
        return yearly_cost(self.amount_minor, self.frequency)

    @property
    def monthly_cost_minor(self) -> int:
        return monthly_cost(self.amount_minor, self.frequency)


# A rule's tags: the same many-to-many idea as transaction_tags.
rule_tags = Table(
    "rule_tags",
    Base.metadata,
    Column("rule_id", ForeignKey("category_rules.id", ondelete="CASCADE"), primary_key=True),
    Column("tag_id", ForeignKey("tags.id", ondelete="CASCADE"), primary_key=True),
)


class CategoryRule(Base):
    """ "When the bank's text contains SWIGGY, use Food delivery." Each user edits their own."""

    __tablename__ = "category_rules"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    match_text: Mapped[str] = mapped_column(String(100))  # whole words to look for
    # A rule without its category means nothing, so deleting a category deletes its rules.
    category_id: Mapped[int] = mapped_column(ForeignKey("categories.id", ondelete="CASCADE"), index=True)
    merchant: Mapped[str | None] = mapped_column(String(100))  # set on the payment if it has none
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)

    category: Mapped[Category] = relationship()
    tags: Mapped[list[Tag]] = relationship(secondary=rule_tags, order_by=Tag.name)

    @property
    def tag_names(self) -> list[str]:
        return [tag.name for tag in self.tags]
