from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field


class UserCreate(BaseModel):
    """What the sign-up endpoint accepts."""

    email: EmailStr
    password: str = Field(min_length=8, max_length=128)


class UserRead(BaseModel):
    """What the API returns about a user. It has no password field, so a password can't leak."""

    # Lets Pydantic read the fields straight from a SQLAlchemy User object.
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: str
    created_at: datetime


class Token(BaseModel):
    """What the login endpoint returns."""

    access_token: str
    token_type: str


class CategoryCreate(BaseModel):
    """What adding a category accepts. Leave parent_id out for a main category."""

    model_config = ConfigDict(str_strip_whitespace=True)

    name: str = Field(min_length=1, max_length=50)
    type: Literal["income", "expense"]
    parent_id: int | None = None


class CategoryRename(BaseModel):
    """What renaming a category accepts."""

    model_config = ConfigDict(str_strip_whitespace=True)

    name: str = Field(min_length=1, max_length=50)


class SubCategoryRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str


class CategoryRead(BaseModel):
    """A category, with its sub-categories when it is a main category."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    type: str
    parent_id: int | None
    sub_categories: list[SubCategoryRead]


class CategoryBrief(BaseModel):
    """How a transaction shows its category, for example Street food in Food & dining."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    parent_name: str | None


class TransactionCreate(BaseModel):
    """What adding or editing a transaction accepts."""

    # Removes spaces at the start and end of text, so " Swiggy " becomes "Swiggy".
    model_config = ConfigDict(str_strip_whitespace=True)

    type: Literal["income", "expense"]
    # A whole number of paise or cents: Rs 249.50 is sent as 24950.
    # strict=True refuses decimals like 249.5 and text like "24950".
    amount_minor: int = Field(strict=True, gt=0, le=1_000_000_000_000)
    # Required on purpose: the app never assumes a currency.
    currency: Literal["INR", "EUR"]
    transaction_date: date
    # One of your own categories (main or sub). Leave it out for "Uncategorised".
    category_id: int | None = None
    note: str | None = Field(default=None, max_length=500)


class TransactionRead(BaseModel):
    """What the API returns about a transaction."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    type: str
    amount_minor: int
    currency: str
    transaction_date: date
    category: CategoryBrief | None  # None means "Uncategorised"
    note: str | None
    tax_tag: str | None
    receipt_path: str | None
    created_at: datetime
    updated_at: datetime
