from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.database import SessionDep
from app.models import Category, User
from app.schemas import CategoryCreate, CategoryRead, CategoryRename
from app.security import CurrentUser

router = APIRouter(prefix="/categories", tags=["categories"])


def get_own_category(db: Session, user: User, category_id: int) -> Category:
    """Find one of this user's categories, or answer 404 (also for someone else's)."""
    category = db.scalar(
        select(Category).where(Category.id == category_id, Category.user_id == user.id)
    )
    if category is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Category not found")
    return category


def check_category_choice(db: Session, user: User, category_id: int | None, payment_type: str) -> None:
    """A payment or recurring payment may only use one of the user's own categories, of the same type.

    Answers 422 (bad data in the request), not 404, because the problem is a value
    in the body, not the address of the request.
    """
    if category_id is None:
        return  # no category: "Uncategorised"
    category = db.scalar(select(Category).where(Category.id == category_id, Category.user_id == user.id))
    if category is None:
        raise HTTPException(status_code=422, detail="Category not found")
    if category.type != payment_type:
        raise HTTPException(
            status_code=422,
            detail=f"This payment is {payment_type}, but the category is for {category.type}",
        )


def name_taken(db: Session, user: User, parent_id: int | None, name: str, ignore_id: int | None = None) -> bool:
    """Is this name already used by another category at the same level?

    "Street food" can't appear twice in Food & dining, but "Flights" can be in both
    Transport and Moving to Germany. Capital letters don't count as different.
    The comparison happens in Python, not SQL, because SQLite's lower() only
    handles English letters while PostgreSQL's handles all of them.
    """
    siblings = db.scalars(
        # "parent_id == None" becomes "parent_id IS NULL" in SQL: the main categories.
        select(Category).where(Category.user_id == user.id, Category.parent_id == parent_id)
    )
    return any(c.name.casefold() == name.casefold() and c.id != ignore_id for c in siblings)


@router.get("", response_model=list[CategoryRead])
def list_categories(db: SessionDep, current_user: CurrentUser) -> list[Category]:
    query = (
        select(Category)
        .where(Category.user_id == current_user.id, Category.parent_id.is_(None))
        # Load every sub-category in one extra query, instead of one query per category.
        .options(selectinload(Category.sub_categories))
        .order_by(Category.id)
    )
    return list(db.scalars(query))


@router.post("", response_model=CategoryRead, status_code=status.HTTP_201_CREATED)
def create_category(category_in: CategoryCreate, db: SessionDep, current_user: CurrentUser) -> Category:
    if category_in.parent_id is not None:
        parent = db.scalar(
            select(Category).where(
                Category.id == category_in.parent_id, Category.user_id == current_user.id
            )
        )
        if parent is None:
            raise HTTPException(status_code=422, detail="Parent category not found")
        if parent.parent_id is not None:
            raise HTTPException(status_code=422, detail="A sub-category can't have sub-categories of its own")
        if parent.type != category_in.type:
            raise HTTPException(status_code=422, detail="A sub-category must have the same type as its parent")

    if name_taken(db, current_user, category_in.parent_id, category_in.name):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="That name is already used here")

    category = Category(
        user_id=current_user.id,
        parent_id=category_in.parent_id,
        name=category_in.name,
        type=category_in.type,
    )
    db.add(category)
    db.commit()
    db.refresh(category)
    return category


@router.put("/{category_id}", response_model=CategoryRead)
def rename_category(
    category_id: int, category_in: CategoryRename, db: SessionDep, current_user: CurrentUser
) -> Category:
    category = get_own_category(db, current_user, category_id)
    if name_taken(db, current_user, category.parent_id, category_in.name, ignore_id=category.id):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="That name is already used here")

    # Payments store the category's id, not its name, so they all show the new name at once.
    category.name = category_in.name
    db.commit()
    db.refresh(category)
    return category


@router.delete("/{category_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_category(category_id: int, db: SessionDep, current_user: CurrentUser) -> None:
    category = get_own_category(db, current_user, category_id)
    if category.sub_categories:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This category still has sub-categories. Delete those first.",
        )

    # The database empties category_id on this category's payments (ON DELETE SET NULL),
    # so they become "Uncategorised" instead of being deleted.
    db.delete(category)
    db.commit()
