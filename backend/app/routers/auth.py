"""Authentication API routes for registration, login, and current user."""

from fastapi import APIRouter, status

from app.core.security import create_access_token
from app.dependencies.auth import CurrentUser
from app.dependencies.db import DbSession
from app.schemas.auth import (
    TokenResponse,
    UserLoginRequest,
    UserRegisterRequest,
    UserResponse,
)
from app.services.auth_service import authenticate_user, register_user

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post(
    "/register",
    response_model=UserResponse,
    status_code=status.HTTP_201_CREATED,
)
def register(payload: UserRegisterRequest, db: DbSession) -> UserResponse:
    """Register a new user account with a bcrypt-hashed password."""
    user = register_user(db, payload)
    return UserResponse.model_validate(user)


@router.post("/login", response_model=TokenResponse)
def login(payload: UserLoginRequest, db: DbSession) -> TokenResponse:
    """Authenticate with email and password and return a JWT access token."""
    user = authenticate_user(db, payload.email, payload.password)
    access_token = create_access_token(subject=user.id)
    return TokenResponse(access_token=access_token, token_type="bearer")


@router.get("/me", response_model=UserResponse)
def read_current_user(current_user: CurrentUser) -> UserResponse:
    """Return the currently authenticated user's public profile."""
    return UserResponse.model_validate(current_user)
