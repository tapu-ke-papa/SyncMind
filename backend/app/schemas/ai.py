"""Pydantic schemas for AI service health checks and Person 3's AI chat integration."""

from datetime import datetime
from enum import Enum
from typing import Any

from pydantic import BaseModel, Field, field_validator


class AIServiceStatus(str, Enum):
    """Availability state of the configured external AI service."""

    HEALTHY = "healthy"
    UNCONFIGURED = "unconfigured"
    UNAVAILABLE = "unavailable"


class AIHealthResponse(BaseModel):
    """Response payload for GET /ai/health."""

    status: AIServiceStatus
    configured: bool
    reachable: bool
    detail: str
    upstream_status_code: int | None = None
    upstream_payload: dict[str, Any] | list[Any] | None = None


class AIUserRole(str, Enum):
    """Valid user_role enum values accepted by Person 3's AI service."""

    FRONTEND = "Frontend"
    BACKEND = "Backend"
    AI_ML = "AI/ML"
    DATABASE = "Database"
    INTEGRATION_TESTING = "Integration/Testing"
    GENERAL = "General"


class AIChatRequest(BaseModel):
    """Incoming request payload for POST /projects/{project_id}/ai/chat."""

    question: str = Field(..., min_length=1, max_length=4000)
    channel_id: str = Field(default="general", min_length=1, max_length=100)
    save_to_memory: bool = True

    @field_validator("question", "channel_id", mode="before")
    @classmethod
    def strip_text_fields(cls, value: str) -> str:
        """Trim surrounding whitespace so blank-only inputs fail min_length validation."""
        return value.strip() if isinstance(value, str) else value


class AIChatDiscussionItem(BaseModel):
    """Discussion message matching Person 3's `ChatMessage` contract."""

    id: str | None = None
    channel_id: str = "general"
    author: str
    role: AIUserRole = AIUserRole.GENERAL
    content: str
    is_ai: bool = False
    timestamp: datetime


class AIChatTaskItem(BaseModel):
    """Task entry matching Person 3's `TaskItem` contract."""

    id: str | None = None
    title: str
    description: str = ""
    status: str = "todo"
    priority: str = "medium"
    assignee: str | None = None
    role: AIUserRole = AIUserRole.GENERAL


class AIGitHubActivityContext(BaseModel):
    """GitHub activity context forwarded to the AI service."""

    repo_name: str = ""
    commits: list[Any] = Field(default_factory=list)
    pull_requests: list[Any] = Field(default_factory=list)
    issues: list[Any] = Field(default_factory=list)


class AIChatContextPayload(BaseModel):
    """Project-scoped context payload matching Person 3's `ProjectContext` schema."""

    project_id: str
    project_name: str
    description: str = ""
    architecture_notes: str = ""
    requirements: list[str] = Field(default_factory=list)
    discussions: list[AIChatDiscussionItem] = Field(default_factory=list)
    tasks: list[AIChatTaskItem] = Field(default_factory=list)
    github_activity: AIGitHubActivityContext = Field(
        default_factory=AIGitHubActivityContext
    )


class AIUpstreamChatRequest(BaseModel):
    """Exact chat request payload expected by Person 3's POST /ai/chat endpoint."""

    project_id: str
    channel_id: str = "general"
    user_name: str
    user_role: AIUserRole
    question: str
    save_to_memory: bool = True
    context: AIChatContextPayload


class AIChatResponse(BaseModel):
    """Chat response matching Person 3's POST /ai/chat response contract."""

    answer: str
    project_id: str
    channel_id: str
    provider: str
    citations: list[Any] = Field(default_factory=list)
    suggested_followups: list[str] = Field(default_factory=list)
