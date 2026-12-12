"""Pydantic schemas for Task creation, partial updates, and responses."""

from datetime import datetime, timezone
from enum import Enum

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator


class TaskStatus(str, Enum):
    """Allowed workflow statuses for a task."""

    TODO = "todo"
    IN_PROGRESS = "in_progress"
    DONE = "done"


class TaskPriority(str, Enum):
    """Allowed priority levels for a task."""

    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"


def _normalize_optional_text(value: str | None) -> str | None:
    """Trim whitespace and convert blank strings to None."""
    if value is None:
        return None
    if isinstance(value, str):
        stripped = value.strip()
        return stripped if stripped else None
    return value


def _normalize_enum_input(value: str | Enum | None) -> str | Enum | None:
    """Lowercase string inputs before enum validation."""
    if isinstance(value, str):
        return value.strip().lower()
    return value


def _normalize_due_date(value: datetime | None) -> datetime | None:
    """Ensure due_date is timezone-aware UTC when provided."""
    if value is None:
        return None
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


class TaskCreateRequest(BaseModel):
    """Request payload for creating a task inside a project."""

    title: str = Field(..., min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=5000)
    assigned_to: int | None = Field(default=None, gt=0)
    status: TaskStatus = TaskStatus.TODO
    priority: TaskPriority = TaskPriority.MEDIUM
    due_date: datetime | None = None

    @field_validator("title", mode="before")
    @classmethod
    def strip_title(cls, value: str) -> str:
        """Trim surrounding whitespace from task title."""
        return value.strip() if isinstance(value, str) else value

    @field_validator("description", mode="before")
    @classmethod
    def clean_description(cls, value: str | None) -> str | None:
        """Normalize optional description."""
        return _normalize_optional_text(value)

    @field_validator("status", "priority", mode="before")
    @classmethod
    def normalize_enums(cls, value: str | Enum) -> str | Enum:
        """Normalize enum string casing."""
        return _normalize_enum_input(value)  # type: ignore[return-value]

    @field_validator("due_date")
    @classmethod
    def ensure_utc_due_date(cls, value: datetime | None) -> datetime | None:
        """Normalize due_date to UTC."""
        return _normalize_due_date(value)


class TaskUpdateRequest(BaseModel):
    """Request payload for partially updating a task."""

    title: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=5000)
    assigned_to: int | None = Field(default=None, gt=0)
    status: TaskStatus | None = None
    priority: TaskPriority | None = None
    due_date: datetime | None = None

    @field_validator("title", mode="before")
    @classmethod
    def validate_title(cls, value: str | None) -> str | None:
        """Reject explicit null or whitespace-only titles."""
        if value is None:
            raise ValueError("Task title cannot be null.")
        return value.strip() if isinstance(value, str) else value

    @field_validator("description", mode="before")
    @classmethod
    def clean_description(cls, value: str | None) -> str | None:
        """Normalize optional description."""
        return _normalize_optional_text(value)

    @field_validator("status", "priority", mode="before")
    @classmethod
    def validate_non_null_enums(cls, value: str | Enum | None) -> str | Enum:
        """Reject explicit null values and normalize enum casing."""
        if value is None:
            raise ValueError("Field cannot be null.")
        return _normalize_enum_input(value)  # type: ignore[return-value]

    @field_validator("due_date")
    @classmethod
    def ensure_utc_due_date(cls, value: datetime | None) -> datetime | None:
        """Normalize due_date to UTC."""
        return _normalize_due_date(value)


class TaskAssigneeResponse(BaseModel):
    """Public assignee summary without exposing sensitive user fields."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str
    email: EmailStr


class TaskResponse(BaseModel):
    """Response payload representing a project task."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    project_id: int
    created_by: int | None
    assigned_to: int | None
    title: str
    description: str | None
    status: str
    priority: str
    due_date: datetime | None
    created_at: datetime
    assignee: TaskAssigneeResponse | None = None
