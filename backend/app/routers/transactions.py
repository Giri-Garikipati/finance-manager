from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import SessionDep
from app.models import Transaction, User
from app.schemas import TransactionCreate, TransactionRead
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


@router.post("", response_model=TransactionRead, status_code=status.HTTP_201_CREATED)
def create_transaction(
    transaction_in: TransactionCreate, db: SessionDep, current_user: CurrentUser
) -> Transaction:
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
