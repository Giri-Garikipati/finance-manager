from datetime import date
from typing import Annotated, Literal

from fastapi import APIRouter, Query
from sqlalchemy import extract, func, select
from sqlalchemy.orm import Session

from app.database import SessionDep
from app.models import Category, Tag, Transaction, User, transaction_tags
from app.months import month_days, month_key, months_up_to, parse_month, percent
from app.recurring import catch_up
from app.routers.recurring import subscription_summaries
from app.schedule import Today
from app.schemas import (
    CategorySpend,
    DashboardSummary,
    LabelSpend,
    SpendingByCategory,
    SpendingByLabel,
    SubCategorySpend,
    Trend,
    TrendMonth,
)
from app.security import CurrentUser

router = APIRouter(prefix="/dashboard", tags=["dashboard"])

# Shared query parameters. FastAPI checks them before any of our code runs (bad ones: 422).
Currency = Annotated[Literal["INR", "EUR"], Query(description="Required: rupees and euros are never added together")]
Month = Annotated[str | None, Query(pattern=r"^\d{4}-(0[1-9]|1[0-2])$", description="Like 2026-11. Default: this month")]
PaymentType = Literal["income", "expense"]


def pick_month(month: str | None, today: date) -> tuple[int, int]:
    return parse_month(month) if month else (today.year, today.month)


def payments_in(user: User, currency: str, first: date, last: date) -> list:
    """The conditions every dashboard query shares: this user, this currency, these dates."""
    return [
        Transaction.user_id == user.id,
        Transaction.currency == currency,
        Transaction.transaction_date >= first,
        Transaction.transaction_date <= last,
    ]


def money_sum():
    """SUM of the amounts, as 0 instead of NULL when there are no payments."""
    return func.coalesce(func.sum(Transaction.amount_minor), 0)


def month_total(db: Session, user: User, currency: str, first: date, last: date, kind: str = "expense") -> int:
    query = select(money_sum()).where(*payments_in(user, currency, first, last), Transaction.type == kind)
    # int(): PostgreSQL's SUM of big whole numbers comes back as a Decimal, SQLite's as an int.
    return int(db.scalar(query))


@router.get("/summary")
def summary(db: SessionDep, current_user: CurrentUser, today: Today, currency: Currency, month: Month = None) -> DashboardSummary:
    catch_up(db, current_user, today)  # count subscription payments that have come due
    year, month_number = pick_month(month, today)
    first, last = month_days(year, month_number)

    # One query: the total and the number of payments for money in and for money out.
    query = (
        select(Transaction.type, money_sum(), func.count(Transaction.id))
        .where(*payments_in(current_user, currency, first, last))
        .group_by(Transaction.type)
    )
    totals = {kind: (int(total), count) for kind, total, count in db.execute(query)}
    earned, payments_in_count = totals.get("income", (0, 0))
    spent, payments_out_count = totals.get("expense", (0, 0))

    subscriptions = next((s for s in subscription_summaries(db, current_user) if s.currency == currency), None)
    return DashboardSummary(
        month=month_key(year, month_number),
        currency=currency,
        earned_minor=earned,
        spent_minor=spent,
        saved_minor=earned - spent,
        savings_rate_percent=percent(earned - spent, earned),
        payments_in=payments_in_count,
        payments_out=payments_out_count,
        subscriptions_monthly_minor=subscriptions.monthly_minor if subscriptions else 0,
    )


@router.get("/spending-by-category")
def spending_by_category(
    db: SessionDep,
    current_user: CurrentUser,
    today: Today,
    currency: Currency,
    month: Month = None,
    type: PaymentType = "expense",
) -> SpendingByCategory:
    catch_up(db, current_user, today)
    year, month_number = pick_month(month, today)
    first, last = month_days(year, month_number)

    # The database adds up each category; Python only arranges the totals.
    query = (
        select(Transaction.category_id, money_sum())
        .where(*payments_in(current_user, currency, first, last), Transaction.type == type)
        .group_by(Transaction.category_id)
    )
    per_category = [(category_id, int(total)) for category_id, total in db.execute(query)]
    categories = {c.id: c for c in db.scalars(select(Category).where(Category.user_id == current_user.id))}

    # Put each sub-category's total inside its main category.
    mains: dict[int | None, dict] = {}
    for category_id, total in per_category:
        category = categories.get(category_id)
        if category is None:  # no category (or a deleted one): "Uncategorised"
            entry = mains.setdefault(None, {"name": "Uncategorised", "total": 0, "direct": 0, "subs": []})
            entry["total"] += total
            entry["direct"] += total
            continue
        main = categories[category.parent_id] if category.parent_id else category
        entry = mains.setdefault(main.id, {"name": main.name, "total": 0, "direct": 0, "subs": []})
        entry["total"] += total
        if category.parent_id:
            entry["subs"].append(SubCategorySpend(id=category.id, name=category.name, total_minor=total))
        else:
            entry["direct"] += total

    grand_total = sum(entry["total"] for entry in mains.values())
    result = [
        CategorySpend(
            id=main_id,
            name=entry["name"],
            total_minor=entry["total"],
            share_percent=percent(entry["total"], grand_total),
            direct_minor=entry["direct"] if main_id is not None else 0,
            sub_categories=sorted(entry["subs"], key=lambda sub: sub.total_minor, reverse=True),
        )
        for main_id, entry in mains.items()
    ]
    result.sort(key=lambda c: c.total_minor, reverse=True)  # largest first
    return SpendingByCategory(
        month=month_key(year, month_number), currency=currency, type=type, total_minor=grand_total, categories=result
    )


@router.get("/spending-by-tag")
def spending_by_tag(db: SessionDep, current_user: CurrentUser, today: Today, currency: Currency, month: Month = None) -> SpendingByLabel:
    """Each tag's spending. A payment with two tags counts in both, so tags can add up to more than you spent."""
    catch_up(db, current_user, today)
    year, month_number = pick_month(month, today)
    first, last = month_days(year, month_number)
    query = (
        select(Tag.name, money_sum(), func.count(Transaction.id))
        .join(transaction_tags, transaction_tags.c.tag_id == Tag.id)
        .join(Transaction, Transaction.id == transaction_tags.c.transaction_id)
        .where(*payments_in(current_user, currency, first, last), Transaction.type == "expense")
        .group_by(Tag.name)
    )
    spent = month_total(db, current_user, currency, first, last)
    items = [
        LabelSpend(label=name, total_minor=int(total), share_percent=percent(int(total), spent), payments=count)
        for name, total, count in db.execute(query)
    ]
    items.sort(key=lambda item: item.total_minor, reverse=True)
    return SpendingByLabel(month=month_key(year, month_number), currency=currency, total_minor=spent, items=items)


@router.get("/spending-by-payment-method")
def spending_by_payment_method(
    db: SessionDep, current_user: CurrentUser, today: Today, currency: Currency, month: Month = None
) -> SpendingByLabel:
    catch_up(db, current_user, today)
    year, month_number = pick_month(month, today)
    first, last = month_days(year, month_number)
    query = (
        select(Transaction.payment_method, money_sum(), func.count(Transaction.id))
        .where(*payments_in(current_user, currency, first, last), Transaction.type == "expense")
        .group_by(Transaction.payment_method)
    )
    rows = [(method or "not_recorded", int(total), count) for method, total, count in db.execute(query)]
    spent = sum(total for _, total, _ in rows)
    items = [
        LabelSpend(label=label, total_minor=total, share_percent=percent(total, spent), payments=count)
        for label, total, count in rows
    ]
    items.sort(key=lambda item: item.total_minor, reverse=True)
    return SpendingByLabel(month=month_key(year, month_number), currency=currency, total_minor=spent, items=items)


@router.get("/trend")
def trend(
    db: SessionDep,
    current_user: CurrentUser,
    today: Today,
    currency: Currency,
    month: Month = None,
    months: Annotated[int, Query(ge=1, le=24)] = 6,
) -> Trend:
    """Spent, earned and saved for each of the last `months` months, ending with `month`."""
    catch_up(db, current_user, today)
    year, month_number = pick_month(month, today)
    wanted = months_up_to(year, month_number, months)
    first, _ = month_days(*wanted[0])
    _, last = month_days(*wanted[-1])

    # extract() is written once; SQLAlchemy turns it into strftime(...) for SQLite
    # and EXTRACT(... FROM ...) for PostgreSQL.
    year_of = extract("year", Transaction.transaction_date)
    month_of = extract("month", Transaction.transaction_date)
    query = (
        select(year_of, month_of, Transaction.type, money_sum())
        .where(*payments_in(current_user, currency, first, last))
        .group_by(year_of, month_of, Transaction.type)
    )
    totals = {(int(y), int(m), kind): int(total) for y, m, kind, total in db.execute(query)}

    # Months with no payments aren't in the query's answer, so they get 0 here.
    result = []
    for y, m in wanted:
        spent = totals.get((y, m, "expense"), 0)
        earned = totals.get((y, m, "income"), 0)
        result.append(TrendMonth(month=month_key(y, m), spent_minor=spent, earned_minor=earned, saved_minor=earned - spent))
    return Trend(currency=currency, months=result)
