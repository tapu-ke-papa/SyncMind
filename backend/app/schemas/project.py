"""Pydantic schemas for Project creation, updates, listing, and detail responses."""

from datetime import datetime
from urllib.parse import urlparse

from pydantic import BaseModel, ConfigDict, Field, field_validator


def _strip_required_name(value: str | None) -> str | None:
    """Trim whitespace from project name."""
    if value is None:
        return None
    if isinstance(value, str):
        return value.strip()
    return value


def _normalize_optional_text(value: str | None) -> str | None:
    """Trim whitespace from optional text and convert blank strings to None."""
    if value is None:
        return None
    if isinstance(value, str):
        stripped = value.strip()
        return stripped if stripped else None
    return value


def _validate_github_repo_url(value: str | None) -> str | None:
    """Validate an optional GitHub repository URL (https://github.com/owner/repo)."""
    normalized = _normalize_optional_text(value)
    if normalized is None:
        return None

    if any(ch.isspace() for ch in normalized):
        raise ValueError("github_repo_url must not contain spaces.")

    parsed = urlparse(normalized)
    if parsed.scheme not in {"https", "http"}:
        raise ValueError("github_repo_url must use http or https.")

    host = (parsed.hostname or "").lower()
    if host not in {"github.com", "www.github.com"}:
        raise ValueError("github_repo_url must point to github.com.")

    path_segments = [segment for segment in parsed.path.split("/") if segment]
    if len(path_segments) < 2:
        raise ValueError("github_repo_url must include both owner and repository name.")

    owner = path_segments[0].strip()
    repo = path_segments[1].strip().removesuffix(".git")
    if not owner or not repo:
        raise ValueError("github_repo_url must include both owner and repository name.")

    return normalized


class ProjectCreateRequest(BaseModel):
    """Request payload for creating a project within a team."""

    team_id: int = Field(..., gt=0)
    name: str = Field(..., min_length=1, max_length=150)
    description: str | None = Field(default=None, max_length=5000)
    github_repo_url: str | None = Field(default=None, max_length=500)

    @field_validator("name", mode="before")
    @classmethod
    def validate_name(cls, value: str) -> str:
        """Trim surrounding whitespace from project name."""
        return _strip_required_name(value)  # type: ignore[return-value]

    @field_validator("description", mode="before")
    @classmethod
    def validate_description(cls, value: str | None) -> str | None:
        """Normalize optional description."""
        return _normalize_optional_text(value)

    @field_validator("github_repo_url", mode="before")
    @classmethod
    def validate_github_url(cls, value: str | None) -> str | None:
        """Validate GitHub repository URL if provided."""
        return _validate_github_repo_url(value)


class ProjectUpdateRequest(BaseModel):
    """Request payload for updating an existing project (team owners only)."""

    name: str | None = Field(default=None, min_length=1, max_length=150)
    description: str | None = Field(default=None, max_length=5000)
    github_repo_url: str | None = Field(default=None, max_length=500)

    @field_validator("name", mode="before")
    @classmethod
    def validate_name(cls, value: str | None) -> str | None:
        """Reject explicit null or whitespace-only names while allowing omission."""
        if value is None:
            raise ValueError("Project name cannot be null.")
        return _strip_required_name(value)

    @field_validator("description", mode="before")
    @classmethod
    def validate_description(cls, value: str | None) -> str | None:
        """Normalize optional description."""
        return _normalize_optional_text(value)

    @field_validator("github_repo_url", mode="before")
    @classmethod
    def validate_github_url(cls, value: str | None) -> str | None:
        """Validate GitHub repository URL if provided."""
        return _validate_github_repo_url(value)


class ProjectTeamInfo(BaseModel):
    """Public team summary embedded in project detail responses."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    description: str | None
    created_at: datetime


class ProjectResponse(BaseModel):
    """Standard project response."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    team_id: int
    name: str
    description: str | None
    github_repo_url: str | None
    created_at: datetime


class ProjectDetailResponse(ProjectResponse):
    """Detailed project response including team metadata."""

    team: ProjectTeamInfo
