from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.database import SessionDep
from app.models import Category, CategoryRule, Transaction, User
from app.routers.tags import find_or_create_tags
from app.rules import apply_rule, best_rule, normalise
from app.schemas import RuleCreate, RuleMatch, RuleRead, RulesApplied
from app.security import CurrentUser

router = APIRouter(prefix="/rules", tags=["rules"])


def load_rules(db: Session, user: User) -> list[CategoryRule]:
    """All of this user's rules, with their categories and tags, oldest first."""
    query = (
        select(CategoryRule)
        .where(CategoryRule.user_id == user.id)
        .options(
            selectinload(CategoryRule.category).selectinload(Category.parent),
            selectinload(CategoryRule.tags),
        )
        .order_by(CategoryRule.id)
    )
    return list(db.scalars(query))


def get_own_rule(db: Session, user: User, rule_id: int) -> CategoryRule:
    """Find one of this user's rules, or answer 404 (also for someone else's)."""
    rule = db.scalar(select(CategoryRule).where(CategoryRule.id == rule_id, CategoryRule.user_id == user.id))
    if rule is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Rule not found")
    return rule


def check_rule(db: Session, user: User, rule_in: RuleCreate, ignore_id: int | None = None) -> None:
    """The category must be yours, and you can't have two rules looking for the same words."""
    category = db.scalar(select(Category).where(Category.id == rule_in.category_id, Category.user_id == user.id))
    if category is None:
        raise HTTPException(status_code=422, detail="Category not found")
    # "Swiggy-Instamart" and "SWIGGY INSTAMART" look for the same words, so they count as the same.
    wanted = normalise(rule_in.match_text)
    for rule in load_rules(db, user):
        if rule.id != ignore_id and normalise(rule.match_text) == wanted:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"You already have a rule for {rule.match_text}",
            )


@router.get("", response_model=list[RuleRead])
def list_rules(db: SessionDep, current_user: CurrentUser) -> list[CategoryRule]:
    return load_rules(db, current_user)


@router.post("", response_model=RuleRead, status_code=status.HTTP_201_CREATED)
def create_rule(rule_in: RuleCreate, db: SessionDep, current_user: CurrentUser) -> CategoryRule:
    check_rule(db, current_user, rule_in)
    rule = CategoryRule(
        user_id=current_user.id,
        match_text=rule_in.match_text,
        category_id=rule_in.category_id,
        merchant=rule_in.merchant,
    )
    rule.tags = find_or_create_tags(db, current_user, rule_in.tags)
    db.add(rule)
    db.commit()
    db.refresh(rule)
    return rule


@router.get("/match")
def match_rule(
    db: SessionDep,
    current_user: CurrentUser,
    text: Annotated[str, Query(min_length=1, max_length=255)],
    type: Literal["income", "expense"] = "expense",
) -> RuleMatch:
    """Which of your rules would win for this bank text? Handy for trying rules out."""
    rule = best_rule(load_rules(db, current_user), text, type)
    return RuleMatch(text=text, rule=RuleRead.model_validate(rule) if rule else None)


@router.put("/{rule_id}", response_model=RuleRead)
def update_rule(rule_id: int, rule_in: RuleCreate, db: SessionDep, current_user: CurrentUser) -> CategoryRule:
    rule = get_own_rule(db, current_user, rule_id)
    check_rule(db, current_user, rule_in, ignore_id=rule.id)
    rule.match_text = rule_in.match_text
    rule.category_id = rule_in.category_id
    rule.merchant = rule_in.merchant
    rule.tags = find_or_create_tags(db, current_user, rule_in.tags)
    db.commit()
    db.refresh(rule)
    return rule


@router.delete("/{rule_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_rule(rule_id: int, db: SessionDep, current_user: CurrentUser) -> None:
    rule = get_own_rule(db, current_user, rule_id)
    db.delete(rule)
    db.commit()


@router.post("/apply")
def apply_rules(db: SessionDep, current_user: CurrentUser) -> RulesApplied:
    """Run your rules on every payment that has no category yet.

    Payments that already have a category are never touched, so a category you
    chose yourself always stays.
    """
    rules = load_rules(db, current_user)
    uncategorised = db.scalars(
        select(Transaction)
        .where(Transaction.user_id == current_user.id, Transaction.category_id.is_(None))
        .options(selectinload(Transaction.tags))
    ).all()

    updated = 0
    for payment in uncategorised:
        # Imported payments are matched on the bank's text; ones you typed in, on their name.
        rule = best_rule(rules, payment.bank_description or payment.name, payment.type)
        if rule is not None:
            apply_rule(payment, rule)
            updated += 1
    db.commit()
    return RulesApplied(updated=updated)
