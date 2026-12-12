"""Pydantic schema for public GitHub repository metadata."""

from datetime import datetime

from pydantic import BaseModel


class GitHubRepositoryResponse(BaseModel):
    """Public repository details fetched from the GitHub REST API."""

    name: str
    full_name: str
    description: str | None = None
    html_url: str
    default_branch: str
    visibility: str
    stars_count: int
    open_issues_count: int
    updated_at: datetime
