from datetime import date, datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator

from app.models import PAYMENT_METHODS
from app.rules import normalise

# "cash", "upi", "debit_card" and so on. Built from the one list in models.py,
# so a new method only needs adding there.
PaymentMethod = Literal[PAYMENT_METHODS]

# One tag name: 1 to 30 characters.
TagName = Annotated[str, Field(min_length=1, max_length=30)]


def clean_tag_names(tags: list[str]) -> list[str]:
    """Trim, lowercase and drop duplicates: ["Friends", " friends "] becomes ["friends"]."""
    cleaned = []
    for tag in tags:
        tag = tag.strip().lower()
        if tag and tag not in cleaned:
            cleaned.append(tag)
    return cleaned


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


class TagRead(BaseModel):
    """One of your tags, with how many payments use it."""

    id: int
    name: str
    payment_count: int


class TagRename(BaseModel):
    """What renaming a tag accepts."""

    name: TagName

    @field_validator("name")
    @classmethod
    def clean_name(cls, name: str) -> str:
        name = name.strip().lower()
        if not name:
            raise ValueError("A tag name can't be only spaces")
        return name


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
    name: str = Field(min_length=1, max_length=100)
    # A whole number of paise or cents: Rs 249.50 is sent as 24950.
    # strict=True refuses decimals like 249.5 and text like "24950".
    amount_minor: int = Field(strict=True, gt=0, le=1_000_000_000_000)
    # Required on purpose: the app never assumes a currency.
    currency: Literal["INR", "EUR"]
    transaction_date: date
    # One of your own categories (main or sub). Leave it out for "Uncategorised".
    category_id: int | None = None
    merchant: str | None = Field(default=None, max_length=100)
    payment_method: PaymentMethod | None = None
    tags: list[TagName] = Field(default_factory=list, max_length=10)
    note: str | None = Field(default=None, max_length=500)

    @field_validator("merchant", "note")
    @classmethod
    def blank_means_none(cls, value: str | None) -> str | None:
        """An empty merchant or note is saved as "nothing", not as empty text."""
        return value or None

    @field_validator("tags")
    @classmethod
    def clean_tags(cls, tags: list[str]) -> list[str]:
        return clean_tag_names(tags)


class TransactionRead(BaseModel):
    """What the API returns about a transaction."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    type: str
    name: str
    amount_minor: int
    currency: str
    transaction_date: date
    category: CategoryBrief | None  # None means "Uncategorised"
    merchant: str | None
    payment_method: str | None
    # Read from the model's tag_names property; sent to the browser as "tags".
    tags: list[str] = Field(validation_alias="tag_names")
    note: str | None
    tax_tag: str | None
    receipt_path: str | None
    # Which recurring payment added this one. None for one-off payments.
    recurring_payment_id: int | None
    # The bank's original text, for payments imported from a statement.
    bank_description: str | None
    created_at: datetime
    updated_at: datetime


class ImportLine(BaseModel):
    """One line of an imported statement: new, already imported, or a problem."""

    model_config = ConfigDict(from_attributes=True)

    line: int
    status: Literal["new", "duplicate", "error"]
    message: str | None
    transaction_date: date | None
    type: str | None
    amount_minor: int | None
    description: str | None
    payment_method: str | None
    # Filled in by the category rules (step 7). None means "Uncategorised".
    category_name: str | None
    merchant: str | None
    tags: list[str]


class ImportReport(BaseModel):
    """What happened to a statement. In a preview (dry_run) nothing is saved."""

    dry_run: bool
    currency: str
    new: int
    duplicates: int
    errors: int
    imported: int  # how many payments were saved: 0 in a preview
    lines: list[ImportLine]


Frequency = Literal["weekly", "monthly", "yearly"]


class RecurringPaymentCreate(BaseModel):
    """What setting up a recurring payment accepts."""

    model_config = ConfigDict(str_strip_whitespace=True)

    type: Literal["income", "expense"]
    name: str = Field(min_length=1, max_length=100)
    amount_minor: int = Field(strict=True, gt=0, le=1_000_000_000_000)
    currency: Literal["INR", "EUR"]  # required: the app never assumes a currency
    category_id: int | None = None
    merchant: str | None = Field(default=None, max_length=100)
    payment_method: PaymentMethod | None = None
    frequency: Frequency
    start_date: date  # the first payment to add
    end_date: date | None = None  # no payments after this, if set

    @field_validator("merchant")
    @classmethod
    def blank_means_none(cls, value: str | None) -> str | None:
        return value or None

    @model_validator(mode="after")
    def end_not_before_start(self) -> "RecurringPaymentCreate":
        if self.end_date is not None and self.end_date < self.start_date:
            raise ValueError("The end date can't be before the start date")
        return self


class RecurringPaymentUpdate(BaseModel):
    """What can be changed later. To change how often it repeats, cancel it and make a new one."""

    model_config = ConfigDict(str_strip_whitespace=True)

    name: str = Field(min_length=1, max_length=100)
    amount_minor: int = Field(strict=True, gt=0, le=1_000_000_000_000)
    category_id: int | None = None
    merchant: str | None = Field(default=None, max_length=100)
    payment_method: PaymentMethod | None = None
    end_date: date | None = None

    @field_validator("merchant")
    @classmethod
    def blank_means_none(cls, value: str | None) -> str | None:
        return value or None


class RecurringPaymentRead(BaseModel):
    """What the API returns about a recurring payment."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    type: str
    name: str
    amount_minor: int
    currency: str
    category: CategoryBrief | None
    merchant: str | None
    payment_method: str | None
    frequency: str
    start_date: date
    end_date: date | None
    next_due_date: date
    status: str
    monthly_cost_minor: int  # average per month, for example a yearly Rs 3,500 is Rs 291.67
    yearly_cost_minor: int  # exact


class RuleCreate(BaseModel):
    """What adding or editing a category rule accepts."""

    model_config = ConfigDict(str_strip_whitespace=True)

    match_text: str = Field(min_length=1, max_length=100)  # whole words to look for, like "swiggy"
    category_id: int
    merchant: str | None = Field(default=None, max_length=100)
    tags: list[TagName] = Field(default_factory=list, max_length=10)

    @field_validator("match_text")
    @classmethod
    def has_a_word(cls, text: str) -> str:
        if not normalise(text):
            raise ValueError("The text to look for needs at least one letter or number")
        return text

    @field_validator("merchant")
    @classmethod
    def blank_means_none(cls, value: str | None) -> str | None:
        return value or None

    @field_validator("tags")
    @classmethod
    def clean_tags(cls, tags: list[str]) -> list[str]:
        return clean_tag_names(tags)


class RuleRead(BaseModel):
    """What the API returns about a category rule."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    match_text: str
    category: CategoryBrief
    merchant: str | None
    tags: list[str] = Field(validation_alias="tag_names")


class RuleMatch(BaseModel):
    """Which rule would win for a piece of bank text. rule is None if no rule fits."""

    text: str
    rule: RuleRead | None


class RulesApplied(BaseModel):
    """How many uncategorised payments the rules filled in."""

    updated: int


class SubscriptionKind(BaseModel):
    """One kind of subscription (its category), for example Video streaming."""

    kind: str
    count: int
    monthly_minor: int
    yearly_minor: int


class SubscriptionSummary(BaseModel):
    """What your active subscriptions cost, in one currency. INR and EUR are never added together."""

    currency: str
    count: int
    monthly_minor: int
    yearly_minor: int
    kinds: list[SubscriptionKind]
