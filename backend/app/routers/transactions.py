from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.database import SessionDep
from app.models import Category, Transaction, User
from app.schemas import TransactionCreate, TransactionRead
from app.security import CurrentUser

router = APIRouter(prefix="/transactions", tags=["transactions"])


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


@router.post("", response_model=TransactionRead, status_code=status.HTTP_201_CREATED)
def create_transaction(
    transaction_in: TransactionCreate, db: SessionDep, current_user: CurrentUser
) -> Transaction:
    check_category(db, current_user, transaction_in)
    # model_dump() turns the request data into a dict: {"type": "expense", ...}
    transaction = Transaction(**transaction_in.model_dump(), user_id=current_user.id)
    db.add(transaction)
    db.commit()
    db.refresh(transaction)  # reload to get the new id and timestamps
    return transaction


@router.get("", response_model=list[TransactionRead])
def list_transactions(
    db: SessionDep,
    current_user: CurrentUser,
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> list[Transaction]:
    query = (
        select(Transaction)
        .where(Transaction.user_id == current_user.id)
        # Load the categories (and their parents) in two extra queries, not one per row.
        .options(selectinload(Transaction.category).selectinload(Category.parent))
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
    # Copy every field from the request onto the saved transaction.
    for field, value in transaction_in.model_dump().items():
        setattr(transaction, field, value)
    db.commit()
    db.refresh(transaction)
    return transaction


@router.delete("/{transaction_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_transaction(transaction_id: int, db: SessionDep, current_user: CurrentUser) -> None:
    transaction = get_own_transaction(db, current_user, transaction_id)
    db.delete(transaction)
    db.commit()
