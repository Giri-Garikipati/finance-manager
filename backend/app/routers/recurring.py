from datetime import timedelta

from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.database import SessionDep
from app.models import Category, RecurringPayment, User
from app.recurring import catch_up, skip_missed
from app.routers.categories import check_category_choice
from app.schedule import Today, round_div
from app.schemas import (
    RecurringPaymentCreate,
    RecurringPaymentRead,
    RecurringPaymentUpdate,
    SubscriptionKind,
    SubscriptionSummary,
)
from app.security import CurrentUser

router = APIRouter(prefix="/recurring-payments", tags=["recurring payments"])
summary_router = APIRouter(prefix="/subscriptions", tags=["recurring payments"])

# How far back a start date may go. Missed payments are added for this period at most.
MAX_BACKFILL = timedelta(days=365)


def get_own_recurring(db: Session, user: User, recurring_id: int) -> RecurringPayment:
    """Find one of this user's recurring payments, or answer 404 (also for someone else's)."""
    recurring = db.scalar(
        select(RecurringPayment).where(
            RecurringPayment.id == recurring_id, RecurringPayment.user_id == user.id
        )
    )
    if recurring is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Recurring payment not found")
    return recurring


def refuse_if_cancelled(recurring: RecurringPayment) -> None:
    if recurring.status == "cancelled":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This recurring payment is cancelled. Set up a new one instead.",
        )


@router.post("", response_model=RecurringPaymentRead, status_code=status.HTTP_201_CREATED)
def create_recurring_payment(
    recurring_in: RecurringPaymentCreate, db: SessionDep, current_user: CurrentUser, today: Today
) -> RecurringPayment:
    if recurring_in.start_date < today - MAX_BACKFILL:
        raise HTTPException(status_code=422, detail="The start date can be at most one year in the past")
    check_category_choice(db, current_user, recurring_in.category_id, recurring_in.type)

    recurring = RecurringPayment(
        **recurring_in.model_dump(),
        user_id=current_user.id,
        next_due_date=recurring_in.start_date,
    )
    db.add(recurring)
    db.commit()
    # If the start date is today or earlier, the payments due so far are added right away.
    catch_up(db, current_user, today)
    db.refresh(recurring)
    return recurring


@router.get("", response_model=list[RecurringPaymentRead])
def list_recurring_payments(db: SessionDep, current_user: CurrentUser, today: Today) -> list[RecurringPayment]:
    catch_up(db, current_user, today)
    query = (
        select(RecurringPayment)
        .where(RecurringPayment.user_id == current_user.id)
        .options(selectinload(RecurringPayment.category).selectinload(Category.parent))
        .order_by(RecurringPayment.id)
    )
    return list(db.scalars(query))


@router.get("/{recurring_id}", response_model=RecurringPaymentRead)
def read_recurring_payment(
    recurring_id: int, db: SessionDep, current_user: CurrentUser, today: Today
) -> RecurringPayment:
    catch_up(db, current_user, today)
    return get_own_recurring(db, current_user, recurring_id)


@router.put("/{recurring_id}", response_model=RecurringPaymentRead)
def update_recurring_payment(
    recurring_id: int,
    recurring_in: RecurringPaymentUpdate,
    db: SessionDep,
    current_user: CurrentUser,
    today: Today,
) -> RecurringPayment:
    # Catch up first, so payments that were already due keep the old details (for example the old price).
    catch_up(db, current_user, today)
    recurring = get_own_recurring(db, current_user, recurring_id)
    if recurring_in.end_date is not None and recurring_in.end_date < recurring.start_date:
        raise HTTPException(status_code=422, detail="The end date can't be before the start date")
    check_category_choice(db, current_user, recurring_in.category_id, recurring.type)

    for field, value in recurring_in.model_dump().items():
        setattr(recurring, field, value)
    db.commit()
    db.refresh(recurring)
    return recurring


@router.post("/{recurring_id}/pause", response_model=RecurringPaymentRead)
def pause_recurring_payment(
    recurring_id: int, db: SessionDep, current_user: CurrentUser, today: Today
) -> RecurringPayment:
    catch_up(db, current_user, today)  # payments due before the pause still get added
    recurring = get_own_recurring(db, current_user, recurring_id)
    refuse_if_cancelled(recurring)
    recurring.status = "paused"
    db.commit()
    db.refresh(recurring)
    return recurring


@router.post("/{recurring_id}/resume", response_model=RecurringPaymentRead)
def resume_recurring_payment(
    recurring_id: int, db: SessionDep, current_user: CurrentUser, today: Today
) -> RecurringPayment:
    recurring = get_own_recurring(db, current_user, recurring_id)
    refuse_if_cancelled(recurring)
    if recurring.status == "paused":
        recurring.status = "active"
        skip_missed(recurring, today)  # payments that fell while paused are not added
        db.commit()
        catch_up(db, current_user, today)  # adds today's payment if one is due today
    db.refresh(recurring)
    return recurring


@router.post("/{recurring_id}/cancel", response_model=RecurringPaymentRead)
def cancel_recurring_payment(
    recurring_id: int, db: SessionDep, current_user: CurrentUser, today: Today
) -> RecurringPayment:
    catch_up(db, current_user, today)
    recurring = get_own_recurring(db, current_user, recurring_id)
    recurring.status = "cancelled"  # final: no more payments, and it can't be resumed
    db.commit()
    db.refresh(recurring)
    return recurring


@router.delete("/{recurring_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_recurring_payment(recurring_id: int, db: SessionDep, current_user: CurrentUser) -> None:
    recurring = get_own_recurring(db, current_user, recurring_id)
    # Its past payments stay. The database empties their link (ON DELETE SET NULL).
    db.delete(recurring)
    db.commit()


@summary_router.get("/summary")
def subscriptions_summary(db: SessionDep, current_user: CurrentUser) -> list[SubscriptionSummary]:
    """Active recurring expenses, totalled per currency and grouped by kind (their category)."""
    return subscription_summaries(db, current_user)


def subscription_summaries(db: Session, user: User) -> list[SubscriptionSummary]:
    """The work behind the summary endpoint, also used by the dashboard."""
    active = db.scalars(
        select(RecurringPayment)
        .where(
            RecurringPayment.user_id == user.id,
            RecurringPayment.status == "active",
            RecurringPayment.type == "expense",
        )
        .options(selectinload(RecurringPayment.category))
    ).all()

    # {currency: {kind: [recurring payments]}}
    groups: dict[str, dict[str, list[RecurringPayment]]] = {}
    for recurring in active:
        kind = recurring.category.name if recurring.category else "Uncategorised"
        groups.setdefault(recurring.currency, {}).setdefault(kind, []).append(recurring)

    summaries = []
    for currency, kinds in sorted(groups.items()):
        kind_rows = []
        for kind, items in kinds.items():
            yearly = sum(r.yearly_cost_minor for r in items)
            kind_rows.append(
                SubscriptionKind(kind=kind, count=len(items), monthly_minor=round_div(yearly, 12), yearly_minor=yearly)
            )
        kind_rows.sort(key=lambda k: k.monthly_minor, reverse=True)
        yearly_total = sum(k.yearly_minor for k in kind_rows)
        summaries.append(
            SubscriptionSummary(
                currency=currency,
                count=sum(k.count for k in kind_rows),
                # Worked out from the exact yearly total, then divided once, so rounding never adds up.
                monthly_minor=round_div(yearly_total, 12),
                yearly_minor=yearly_total,
                kinds=kind_rows,
            )
        )
    return summaries
