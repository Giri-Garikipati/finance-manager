from fastapi import APIRouter, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import SessionDep
from app.models import Tag, User, transaction_tags
from app.schemas import TagRead, TagRename
from app.security import CurrentUser

router = APIRouter(prefix="/tags", tags=["tags"])

# Tags are created automatically the first time a payment uses them,
# so there is no "add a tag" endpoint here.


def get_own_tag(db: Session, user: User, tag_id: int) -> Tag:
    """Find one of this user's tags, or answer 404 (also for someone else's)."""
    tag = db.scalar(select(Tag).where(Tag.id == tag_id, Tag.user_id == user.id))
    if tag is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tag not found")
    return tag


def find_or_create_tags(db: Session, user: User, names: list[str]) -> list[Tag]:
    """Turn tag names into Tag rows: reuse the user's existing tags, make new ones for the rest.

    Used by payments and by category rules. New Tag objects are saved together with
    whatever they're attached to.
    """
    if not names:
        return []
    existing = {
        tag.name: tag
        for tag in db.scalars(select(Tag).where(Tag.user_id == user.id, Tag.name.in_(names)))
    }
    return [existing.get(name) or Tag(user_id=user.id, name=name) for name in names]


def payment_count(db: Session, tag: Tag) -> int:
    """How many payments have this tag: the number of its rows in the link table."""
    query = select(func.count()).select_from(transaction_tags).where(transaction_tags.c.tag_id == tag.id)
    return db.scalar(query)


@router.get("")
def list_tags(db: SessionDep, current_user: CurrentUser) -> list[TagRead]:
    # One query: every tag with how many payments use it. The outer join keeps tags
    # that no payment uses any more (they get a count of 0).
    query = (
        select(Tag.id, Tag.name, func.count(transaction_tags.c.transaction_id))
        .outerjoin(transaction_tags, transaction_tags.c.tag_id == Tag.id)
        .where(Tag.user_id == current_user.id)
        .group_by(Tag.id, Tag.name)
        .order_by(Tag.name)
    )
    return [
        TagRead(id=tag_id, name=name, payment_count=count)
        for tag_id, name, count in db.execute(query)
    ]


@router.put("/{tag_id}")
def rename_tag(tag_id: int, tag_in: TagRename, db: SessionDep, current_user: CurrentUser) -> TagRead:
    tag = get_own_tag(db, current_user, tag_id)
    name_taken = db.scalar(
        select(Tag.id).where(Tag.user_id == current_user.id, Tag.name == tag_in.name, Tag.id != tag.id)
    )
    if name_taken is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="You already have a tag with that name")

    # Payments link to the tag's id, so they all show the new name at once.
    tag.name = tag_in.name
    db.commit()
    return TagRead(id=tag.id, name=tag.name, payment_count=payment_count(db, tag))


@router.delete("/{tag_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_tag(tag_id: int, db: SessionDep, current_user: CurrentUser) -> None:
    tag = get_own_tag(db, current_user, tag_id)
    # The database deletes this tag's link rows (ON DELETE CASCADE): the tag disappears
    # from its payments, and the payments themselves stay.
    db.delete(tag)
    db.commit()
