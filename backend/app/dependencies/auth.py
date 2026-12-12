"""Authentication dependencies for protecting FastAPI routes."""

from typing import Annotated

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.security import decode_access_token
from app.dependencies.db import DbSession
from app.models.user import User

bearer_scheme = HTTPBearer(auto_error=False)


def get_current_user(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer_scheme)],
    db: DbSession,
) -> User:
    """Validate the Bearer JWT token and return the authenticated User."""
    unauthorized_exc = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials.",
        headers={"WWW-Authenticate": "Bearer"},
    )

    if (
        credentials is None
        or credentials.scheme.lower() != "bearer"
        or not credentials.credentials
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Not authenticated.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    try:
        payload = decode_access_token(credentials.credentials)
    except (jwt.PyJWTError, RuntimeError) as exc:
        raise unauthorized_exc from exc

    subject = payload.get("sub")
    if subject is None:
        raise unauthorized_exc

    try:
        user_id = int(subject)
    except (TypeError, ValueError) as exc:
        raise unauthorized_exc from exc

    user = db.get(User, user_id)
    if user is None:
        raise unauthorized_exc
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]

__all__ = ["bearer_scheme", "get_current_user", "CurrentUser"]
