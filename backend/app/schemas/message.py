"""Pydantic schemas for project collaboration messages."""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator


class MessageCreateRequest(BaseModel):
    """Request payload for posting a message in a project."""

    content: str = Field(..., min_length=1, max_length=4000)

    @field_validator("content", mode="before")
    @classmethod
    def strip_content(cls, value: str) -> str:
        """Trim surrounding whitespace so blank-only messages are rejected."""
        return value.strip() if isinstance(value, str) else value


class MessageAuthorResponse(BaseModel):
    """Public author details for a message without exposing sensitive fields."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str
    email: EmailStr


class MessageResponse(BaseModel):
    """Response payload representing a project message."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    project_id: int
    user_id: int
    content: str
    created_at: datetime
    user: MessageAuthorResponse
