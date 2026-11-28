from datetime import datetime, timedelta, timezone
from typing import Annotated

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from pwdlib import PasswordHash

from app.config import settings
from app.database import SessionDep
from app.models import User

ALGORITHM = "HS256"

# Argon2, the currently recommended password-hashing algorithm.
password_hash = PasswordHash.recommended()

# Protected routes expect the header "Authorization: Bearer <token>".
# tokenUrl tells the /docs page where to log in to get a token.
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/auth/login")


def hash_password(password: str) -> str:
    return password_hash.hash(password)


def verify_password(password: str, hashed_password: str) -> bool:
    return password_hash.verify(password, hashed_password)


def create_access_token(user_id: int, expires_delta: timedelta | None = None) -> str:
    """Make a signed token that says "this is user <user_id>" until it expires."""
    if expires_delta is None:
        expires_delta = timedelta(minutes=settings.access_token_expire_minutes)
    payload = {
        "sub": str(user_id),  # "subject": who the token is about
        "exp": datetime.now(timezone.utc) + expires_delta,  # expiry time
    }
    return jwt.encode(payload, settings.jwt_secret_key, algorithm=ALGORITHM)


def get_current_user(token: Annotated[str, Depends(oauth2_scheme)], db: SessionDep) -> User:
    """Read the token from the request and return the user it belongs to, or answer 401."""
    credentials_error = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        # Checks the signature and the expiry time; raises an error if either is wrong.
        payload = jwt.decode(token, settings.jwt_secret_key, algorithms=[ALGORITHM])
        user_id = int(payload["sub"])
    except (jwt.InvalidTokenError, KeyError, ValueError):
        raise credentials_error

    user = db.get(User, user_id)
    if user is None:
        raise credentials_error
    return user


# Endpoints write `current_user: CurrentUser` to require a logged-in user.
CurrentUser = Annotated[User, Depends(get_current_user)]
