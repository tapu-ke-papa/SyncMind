"""Pydantic schemas for user authentication and JWT responses."""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator


def _validate_password_byte_length(password: str) -> str:
    """Ensure password does not exceed bcrypt's 72-byte limit."""
    if len(password.encode("utf-8")) > 72:
        raise ValueError("Password must be at most 72 bytes.")
    return password


class UserRegisterRequest(BaseModel):
    """Request payload for registering a new user."""

    username: str = Field(
        ...,
        min_length=3,
        max_length=50,
        pattern=r"^[a-zA-Z0-9_.-]+$",
        description="Unique username (3-50 alphanumeric, '_', '.', or '-' characters).",
    )
    email: EmailStr
    password: str = Field(..., min_length=8, max_length=72)

    @field_validator("username", mode="before")
    @classmethod
    def strip_username(cls, value: str) -> str:
        """Trim surrounding whitespace from username before validation."""
        return value.strip() if isinstance(value, str) else value

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: EmailStr) -> str:
        """Normalize email to lowercase."""
        return str(value).strip().lower()

    @field_validator("password")
    @classmethod
    def check_password_bytes(cls, value: str) -> str:
        """Ensure password fits within bcrypt's 72-byte limit."""
        return _validate_password_byte_length(value)


class UserLoginRequest(BaseModel):
    """Request payload for logging in with email and password."""

    email: EmailStr
    password: str = Field(..., min_length=1, max_length=72)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: EmailStr) -> str:
        """Normalize email to lowercase."""
        return str(value).strip().lower()


class UserResponse(BaseModel):
    """Public user information returned by authentication endpoints."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str
    email: EmailStr
    created_at: datetime


class TokenResponse(BaseModel):
    """JWT access token response."""

    access_token: str
    token_type: str = "bearer"
