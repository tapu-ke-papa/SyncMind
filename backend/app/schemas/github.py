"""Pydantic schemas for public GitHub repository metadata and activity."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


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


class GitHubCommitSummary(BaseModel):
    """Commit summary matching Person 3's GitHubCommit contract."""

    sha: str
    message: str
    author: str
    timestamp: datetime | None = None
    files_changed: list[str] = Field(default_factory=list)
    diff_summary: str = ""


class GitHubPullRequestSummary(BaseModel):
    """Pull request summary matching Person 3's GitHubPullRequest contract."""

    number: int
    title: str
    author: str
    state: Literal["open", "closed", "merged"] = "open"
    description: str = ""
    files_changed: list[str] = Field(default_factory=list)
    diff_summary: str = ""


class GitHubIssueSummary(BaseModel):
    """Issue summary matching Person 3's GitHubIssue contract."""

    number: int
    title: str
    state: Literal["open", "closed"] = "open"
    labels: list[str] = Field(default_factory=list)
    body: str = ""


class GitHubActivityResponse(BaseModel):
    """Aggregated GitHub commits, pull requests, and issues for a project."""

    repo_name: str = ""
    commits: list[GitHubCommitSummary] = Field(default_factory=list)
    pull_requests: list[GitHubPullRequestSummary] = Field(default_factory=list)
    issues: list[GitHubIssueSummary] = Field(default_factory=list)
