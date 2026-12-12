"""Pydantic schemas for team creation, listing, details, and membership management."""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator


class TeamCreateRequest(BaseModel):
    """Request payload for creating a new team."""

    name: str = Field(..., min_length=1, max_length=100)
    description: str | None = Field(default=None, max_length=2000)

    @field_validator("name", mode="before")
    @classmethod
    def strip_name(cls, value: str) -> str:
        """Trim surrounding whitespace from the team name."""
        return value.strip() if isinstance(value, str) else value

    @field_validator("description", mode="before")
    @classmethod
    def normalize_description(cls, value: str | None) -> str | None:
        """Trim description whitespace and convert blank strings to None."""
        if value is None:
            return None
        if isinstance(value, str):
            stripped = value.strip()
            return stripped if stripped else None
        return value


class TeamMemberAddRequest(BaseModel):
    """Request payload for adding an existing user to a team by email."""

    email: EmailStr

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: EmailStr) -> str:
        """Normalize email to lowercase."""
        return str(value).strip().lower()


class TeamMemberResponse(BaseModel):
    """Public team member details without exposing sensitive user fields."""

    model_config = ConfigDict(from_attributes=True)

    user_id: int
    username: str
    email: EmailStr
    role: str
    joined_at: datetime


class TeamSummaryResponse(BaseModel):
    """Team summary including the current user's role in the team."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    description: str | None
    role: str
    created_at: datetime


class TeamDetailResponse(TeamSummaryResponse):
    """Detailed team view including all team members."""

    members: list[TeamMemberResponse]
