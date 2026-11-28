from typing import Annotated, Literal

from fastapi import APIRouter, Form, HTTPException, UploadFile, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.database import SessionDep
from app.importer import ImportFileError, parse_statement
from app.models import Transaction
from app.routers.rules import load_rules
from app.rules import apply_rule, best_rule
from app.schemas import ImportLine, ImportReport
from app.security import CurrentUser

router = APIRouter(prefix="/imports", tags=["imports"])

# FastAPI refuses a bigger upload (413) before reading all of it. The limit counts the
# whole request, so it is a little over 2 MB to leave room for the form's own overhead.
MAX_UPLOAD_BYTES = 2 * 1024 * 1024


@router.post("/csv", max_body_size=MAX_UPLOAD_BYTES)
def import_csv(
    file: UploadFile,
    currency: Annotated[Literal["INR", "EUR"], Form()],  # required: the app never guesses a currency
    db: SessionDep,
    current_user: CurrentUser,
    dry_run: bool = True,  # a preview unless you ask for dry_run=false
) -> ImportReport:
    content = file.file.read()
    try:
        # "utf-8-sig" also removes the invisible marker Excel adds at the start of some files.
        text = content.decode("utf-8-sig")
    except UnicodeDecodeError:
        raise HTTPException(
            status_code=422, detail="The file isn't readable text. In Excel, save it as 'CSV UTF-8'."
        )
    try:
        lines = parse_statement(text)
    except ImportFileError as problem:
        raise HTTPException(status_code=422, detail=str(problem))

    # Which of these lines did this user import before?
    fingerprints = [line.fingerprint for line in lines if line.status == "new"]
    already_imported = set(
        db.scalars(
            select(Transaction.import_fingerprint).where(
                Transaction.user_id == current_user.id,
                Transaction.import_fingerprint.in_(fingerprints),
            )
        )
    )
    for line in lines:
        if line.status == "new" and line.fingerprint in already_imported:
            line.status = "duplicate"
            line.message = "Already imported, so it is skipped"

    # Step 7: find the rule for each line, so the preview already shows its category.
    rules = load_rules(db, current_user)
    rule_for_line = {}
    for line in lines:
        if line.status == "error":
            continue
        rule = best_rule(rules, line.description, line.type)
        if rule is not None:
            rule_for_line[line.line] = rule
            line.category_name = rule.category.name
            line.merchant = rule.merchant
            line.tags = rule.tag_names

    new_lines = [line for line in lines if line.status == "new"]
    if not dry_run and new_lines:
        for line in new_lines:
            payment = Transaction(
                user_id=current_user.id,
                type=line.type,
                name=line.description[:100],
                amount_minor=line.amount_minor,
                currency=currency,
                transaction_date=line.transaction_date,
                payment_method=line.payment_method,
                bank_description=line.description[:255],
                import_fingerprint=line.fingerprint,
            )
            if line.line in rule_for_line:
                apply_rule(payment, rule_for_line[line.line])
            db.add(payment)
        try:
            db.commit()  # all new lines are saved together, or none are
        except IntegrityError:
            # The database's "same line can't be imported twice" rule caught a duplicate,
            # for example the same file uploaded twice at the same moment.
            db.rollback()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Some of these lines were imported at the same moment. Upload the file again to see what's left.",
            )

    return ImportReport(
        dry_run=dry_run,
        currency=currency,
        new=len(new_lines),
        duplicates=sum(line.status == "duplicate" for line in lines),
        errors=sum(line.status == "error" for line in lines),
        imported=0 if dry_run else len(new_lines),
        lines=[ImportLine.model_validate(line) for line in lines],
    )
