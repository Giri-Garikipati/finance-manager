from datetime import date
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.database import SessionDep
from app.models import Category, Tag, Transaction, User
from app.schemas import PaymentMethod, TransactionCreate, TransactionRead
from app.security import CurrentUser

router = APIRouter(prefix="/transactions", tags=["transactions"])


def get_own_transaction(db: Session, user: User, transaction_id: int) -> Transaction:
    """Find one of this user's transactions, or answer 404.

    Someone else's transaction also gets 404, so the app never reveals that it exists.
    """
    transaction = db.scalar(
        select(Transaction).where(
            Transaction.id == transaction_id,
            Transaction.user_id == user.id,
        )
    )
    if transaction is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Transaction not found")
    return transaction


def check_category(db: Session, user: User, transaction_in: TransactionCreate) -> None:
    """The chosen category must be one of this user's, and of the same type.

    Answers 422 (bad data in the request), not 404, because the problem is a value
    in the body, not the address of the request.
    """
    if transaction_in.category_id is None:
        return  # no category: the payment is "Uncategorised"
    category = db.scalar(
        select(Category).where(
            Category.id == transaction_in.category_id, Category.user_id == user.id
        )
    )
    if category is None:
        raise HTTPException(status_code=422, detail="Category not found")
    if category.type != transaction_in.type:
        raise HTTPException(
            status_code=422,
            detail=f"This payment is {transaction_in.type}, but the category is for {category.type}",
        )


def find_or_create_tags(db: Session, user: User, names: list[str]) -> list[Tag]:
    """Turn tag names into Tag rows: reuse the user's existing tags, make new ones for the rest."""
    if not names:
        return []
    existing = {
        tag.name: tag
        for tag in db.scalars(select(Tag).where(Tag.user_id == user.id, Tag.name.in_(names)))
    }
    # New Tag objects are saved together with the payment they're attached to.
    return [existing.get(name) or Tag(user_id=user.id, name=name) for name in names]


@router.post("", response_model=TransactionRead, status_code=status.HTTP_201_CREATED)
def create_transaction(
    transaction_in: TransactionCreate, db: SessionDep, current_user: CurrentUser
) -> Transaction:
    check_category(db, current_user, transaction_in)
    tags = find_or_create_tags(db, current_user, transaction_in.tags)
    # model_dump() turns the request data into a dict: {"type": "expense", ...}.
    # Tags are left out here because they live in their own table.
    transaction = Transaction(**transaction_in.model_dump(exclude={"tags"}), user_id=current_user.id)
    transaction.tags = tags
    db.add(transaction)
    db.commit()
    db.refresh(transaction)  # reload to get the new id and timestamps
    return transaction


@router.get("", response_model=list[TransactionRead])
def list_transactions(
    db: SessionDep,
    current_user: CurrentUser,
    search: Annotated[str | None, Query(max_length=100)] = None,
    date_from: date | None = None,
    date_to: date | None = None,
    category_id: int | None = None,
    payment_method: PaymentMethod | None = None,
    tag: str | None = None,
    type: Literal["income", "expense"] | None = None,
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> list[Transaction]:
    query = select(Transaction).where(Transaction.user_id == current_user.id)

    # Each filter that was sent adds one more condition. A payment must match all of them.
    if search:
        text = search.strip().lower()
        # autoescape=True makes characters like % and _ count as plain text, not wildcards.
        query = query.where(
            or_(
                func.lower(Transaction.name).contains(text, autoescape=True),
                func.lower(Transaction.merchant).contains(text, autoescape=True),
                func.lower(Transaction.note).contains(text, autoescape=True),
            )
        )
    if date_from:
        query = query.where(Transaction.transaction_date >= date_from)
    if date_to:
        query = query.where(Transaction.transaction_date <= date_to)
    if category_id is not None:
        # A main category includes its sub-categories: Food & dining also finds Street food.
        sub_category_ids = select(Category.id).where(Category.parent_id == category_id)
        query = query.where(
            or_(
                Transaction.category_id == category_id,
                Transaction.category_id.in_(sub_category_ids),
            )
        )
    if payment_method:
        query = query.where(Transaction.payment_method == payment_method)
    if tag:
        # "any" means: at least one of this payment's tags has this name.
        query = query.where(Transaction.tags.any(Tag.name == tag.strip().lower()))
    if type:
        query = query.where(Transaction.type == type)

    query = (
        query
        # Load categories (and their parents) and tags in a few extra queries, not one per row.
        .options(
            selectinload(Transaction.category).selectinload(Category.parent),
            selectinload(Transaction.tags),
        )
        .order_by(Transaction.transaction_date.desc(), Transaction.id.desc())  # newest first
        .limit(limit)
        .offset(offset)
    )
    return list(db.scalars(query))


@router.get("/{transaction_id}", response_model=TransactionRead)
def read_transaction(transaction_id: int, db: SessionDep, current_user: CurrentUser) -> Transaction:
    return get_own_transaction(db, current_user, transaction_id)


@router.put("/{transaction_id}", response_model=TransactionRead)
def update_transaction(
    transaction_id: int, transaction_in: TransactionCreate, db: SessionDep, current_user: CurrentUser
) -> Transaction:
    transaction = get_own_transaction(db, current_user, transaction_id)
    check_category(db, current_user, transaction_in)
    tags = find_or_create_tags(db, current_user, transaction_in.tags)
    # Copy every field from the request onto the saved transaction, then replace its tags.
    for field, value in transaction_in.model_dump(exclude={"tags"}).items():
        setattr(transaction, field, value)
    transaction.tags = tags
    db.commit()
    db.refresh(transaction)
    return transaction


@router.delete("/{transaction_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_transaction(transaction_id: int, db: SessionDep, current_user: CurrentUser) -> None:
    transaction = get_own_transaction(db, current_user, transaction_id)
    db.delete(transaction)
    db.commit()
