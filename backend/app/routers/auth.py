from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import select

from app.database import SessionDep
from app.models import User
from app.schemas import Token, UserCreate, UserRead
from app.security import CurrentUser, create_access_token, hash_password, verify_password
from app.starter_categories import add_starter_categories
from app.starter_rules import add_starter_rules

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/signup", response_model=UserRead, status_code=status.HTTP_201_CREATED)
def signup(user_in: UserCreate, db: SessionDep) -> User:
    email = user_in.email.lower()

    existing_user = db.scalar(select(User).where(User.email == email))
    if existing_user is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email is already registered")

    user = User(email=email, hashed_password=hash_password(user_in.password))
    db.add(user)
    db.flush()  # sends the INSERT now so user.id exists, but doesn't commit yet
    categories = add_starter_categories(db, user.id)
    add_starter_rules(db, user.id, categories)
    db.commit()  # the user, their categories and their rules are saved together, or not at all
    db.refresh(user)  # reload from the database to get the new id and created_at
    return user


@router.post("/login")
def login(form: Annotated[OAuth2PasswordRequestForm, Depends()], db: SessionDep) -> Token:
    # The standard login form calls this field "username". We put the email in it.
    email = form.username.lower()

    user = db.scalar(select(User).where(User.email == email))
    # Same answer for "no such email" and "wrong password", so login can't be used
    # to find out which emails have accounts.
    if user is None or not verify_password(form.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )

    return Token(access_token=create_access_token(user.id), token_type="bearer")


@router.get("/me", response_model=UserRead)
def read_me(current_user: CurrentUser) -> User:
    return current_user
