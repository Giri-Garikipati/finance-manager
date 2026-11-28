"""Catch-up: add the payments that recurring payments owe, up to today.

There is no background job. Whenever someone looks at their payments or
subscriptions, the back end calls catch_up() first. Each recurring payment
remembers its next due date and moves it forward as it adds payments, so calling
this twice adds nothing the second time.
"""

from datetime import date

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models import RecurringPayment, Transaction, User
from app.schedule import next_due


def is_due(recurring: RecurringPayment, today: date) -> bool:
    """Should the app add a payment for this recurring payment's next due date now?"""
    if recurring.status != "active":
        return False
    if recurring.next_due_date > today:
        return False
    if recurring.end_date is not None and recurring.next_due_date > recurring.end_date:
        return False
    return True


def catch_up(db: Session, user: User, today: date) -> None:
    """Add every payment that has come due since the last catch-up, then save."""
    candidates = db.scalars(
        select(RecurringPayment).where(
            RecurringPayment.user_id == user.id,
            RecurringPayment.status == "active",
            RecurringPayment.next_due_date <= today,
        )
    ).all()

    for recurring in candidates:
        while is_due(recurring, today):
            db.add(
                Transaction(
                    user_id=user.id,
                    type=recurring.type,
                    name=recurring.name,
                    amount_minor=recurring.amount_minor,
                    currency=recurring.currency,
                    transaction_date=recurring.next_due_date,
                    category_id=recurring.category_id,
                    merchant=recurring.merchant,
                    payment_method=recurring.payment_method,
                    recurring_payment_id=recurring.id,
                )
            )
            recurring.next_due_date = next_due(
                recurring.next_due_date, recurring.frequency, recurring.start_date.day
            )

    try:
        db.commit()
    except IntegrityError:
        # Another request added the same payments a moment earlier. The database's
        # "one payment per recurring payment per date" rule stopped the duplicates;
        # we drop our copies and keep theirs.
        db.rollback()


def skip_missed(recurring: RecurringPayment, today: date) -> None:
    """When resuming, jump past the due dates that fell while it was paused."""
    while recurring.next_due_date < today:
        recurring.next_due_date = next_due(
            recurring.next_due_date, recurring.frequency, recurring.start_date.day
        )
