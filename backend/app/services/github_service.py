"""Service for fetching public GitHub repository metadata and activity via GitHub REST API."""

import logging
from typing import Literal
from urllib.parse import urlparse

import httpx
from fastapi import HTTPException, status
from pydantic import ValidationError
from sqlalchemy.orm import Session

from app.models.project import Project
from app.schemas.github import (
    GitHubActivityResponse,
    GitHubCommitSummary,
    GitHubIssueSummary,
    GitHubPullRequestSummary,
    GitHubRepositoryResponse,
)
from app.services.project_service import get_project_or_404
from app.services.team_service import require_team_member

logger = logging.getLogger(__name__)

GITHUB_API_BASE_URL = "https://api.github.com"
GITHUB_REQUEST_HEADERS = {
    "Accept": "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "SyncMind-Backend",
}


def parse_github_owner_repo(github_repo_url: str) -> tuple[str, str]:
    """Extract `(owner, repo)` from a GitHub repository URL."""
    parsed = urlparse(github_repo_url.strip())
    host = (parsed.hostname or "").lower()
    if parsed.scheme not in {"http", "https"} or host not in {"github.com", "www.github.com"}:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Project has an invalid GitHub repository URL.",
        )

    segments = [segment for segment in parsed.path.split("/") if segment]
    if len(segments) < 2:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="GitHub repository URL must include both owner and repository name.",
        )

    owner = segments[0].strip()
    repo = segments[1].strip().removesuffix(".git")
    if not owner or not repo:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="GitHub repository URL must include both owner and repository name.",
        )

    return owner, repo


def _create_async_client() -> httpx.AsyncClient:
    """Create a configured async HTTP client for GitHub public REST API calls."""
    return httpx.AsyncClient(
        base_url=GITHUB_API_BASE_URL,
        headers=GITHUB_REQUEST_HEADERS,
        timeout=httpx.Timeout(10.0),
    )


def _handle_github_error_response(response: httpx.Response) -> None:
    """Raise a clear, non-crashing HTTPException for failed GitHub REST API responses."""
    if response.status_code == status.HTTP_404_NOT_FOUND:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="GitHub repository was not found or is not public.",
        )

    if response.status_code in {status.HTTP_403_FORBIDDEN, status.HTTP_429_TOO_MANY_REQUESTS}:
        remaining = response.headers.get("x-ratelimit-remaining")
        body_text = response.text.lower()
        if (
            response.status_code == status.HTTP_429_TOO_MANY_REQUESTS
            or remaining == "0"
            or "rate limit" in body_text
        ):
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="GitHub API rate limit exceeded. Please try again later.",
            )
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="GitHub API rejected the request.",
        )

    raise HTTPException(
        status_code=status.HTTP_502_BAD_GATEWAY,
        detail=f"GitHub API returned an unexpected error (HTTP {response.status_code}).",
    )


async def fetch_public_repository(owner: str, repo: str) -> GitHubRepositoryResponse:
    """Fetch public repository metadata from GitHub's REST API."""
    try:
        async with _create_async_client() as client:
            response = await client.get(f"/repos/{owner}/{repo}")
    except httpx.TimeoutException as exc:
        raise HTTPException(
            status_code=status.HTTP_504_GATEWAY_TIMEOUT,
            detail="GitHub API request timed out. Please try again later.",
        ) from exc
    except httpx.RequestError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Unable to reach the GitHub API.",
        ) from exc

    if response.status_code >= 400:
        _handle_github_error_response(response)

    try:
        data = response.json()
        visibility = data.get("visibility") or (
            "private" if data.get("private") else "public"
        )
        return GitHubRepositoryResponse(
            name=data["name"],
            full_name=data["full_name"],
            description=data.get("description"),
            html_url=data["html_url"],
            default_branch=data["default_branch"],
            visibility=visibility,
            stars_count=data["stargazers_count"],
            open_issues_count=data["open_issues_count"],
            updated_at=data["updated_at"],
        )
    except (ValueError, KeyError, TypeError, ValidationError) as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Received an invalid response payload from the GitHub API.",
        ) from exc


async def fetch_public_github_activity(
    owner: str,
    repo: str,
    *,
    limit: int = 10,
) -> GitHubActivityResponse:
    """Fetch recent commits, pull requests, and issues from GitHub's public REST API."""
    per_page = max(1, min(limit, 30))
    try:
        async with _create_async_client() as client:
            commits_resp = await client.get(
                f"/repos/{owner}/{repo}/commits",
                params={"per_page": per_page},
            )
            pulls_resp = await client.get(
                f"/repos/{owner}/{repo}/pulls",
                params={"state": "all", "per_page": per_page},
            )
            issues_resp = await client.get(
                f"/repos/{owner}/{repo}/issues",
                params={"state": "all", "per_page": per_page},
            )
    except httpx.TimeoutException as exc:
        raise HTTPException(
            status_code=status.HTTP_504_GATEWAY_TIMEOUT,
            detail="GitHub API request timed out. Please try again later.",
        ) from exc
    except httpx.RequestError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Unable to reach the GitHub API.",
        ) from exc

    # GitHub returns 409 Conflict for /commits when a repository is completely empty
    commits_data: list[dict] = []
    if commits_resp.status_code == status.HTTP_409_CONFLICT:
        commits_data = []
    elif commits_resp.status_code >= 400:
        _handle_github_error_response(commits_resp)
    else:
        commits_data = commits_resp.json()

    if pulls_resp.status_code >= 400:
        _handle_github_error_response(pulls_resp)
    pulls_data: list[dict] = pulls_resp.json()

    if issues_resp.status_code >= 400:
        _handle_github_error_response(issues_resp)
    issues_data: list[dict] = issues_resp.json()

    commits = [
        GitHubCommitSummary(
            sha=str(item.get("sha", "")),
            message=str((item.get("commit") or {}).get("message", "")),
            author=str(
                ((item.get("commit") or {}).get("author") or {}).get("name")
                or (item.get("author") or {}).get("login")
                or "unknown"
            ),
            timestamp=((item.get("commit") or {}).get("author") or {}).get("date"),
        )
        for item in commits_data
        if isinstance(item, dict)
    ]

    pull_requests: list[GitHubPullRequestSummary] = []
    for item in pulls_data:
        if not isinstance(item, dict):
            continue
        state: Literal["open", "closed", "merged"] = "open"
        if item.get("merged_at"):
            state = "merged"
        elif item.get("state") == "closed":
            state = "closed"
        pull_requests.append(
            GitHubPullRequestSummary(
                number=int(item["number"]),
                title=str(item.get("title", "")),
                author=str((item.get("user") or {}).get("login", "unknown")),
                state=state,
                description=str(item.get("body") or ""),
            )
        )

    issues: list[GitHubIssueSummary] = []
    for item in issues_data:
        if not isinstance(item, dict) or "pull_request" in item:
            continue
        issue_state: Literal["open", "closed"] = (
            "closed" if item.get("state") == "closed" else "open"
        )
        labels = [
            str(lbl.get("name", ""))
            for lbl in item.get("labels", [])
            if isinstance(lbl, dict) and lbl.get("name")
        ]
        issues.append(
            GitHubIssueSummary(
                number=int(item["number"]),
                title=str(item.get("title", "")),
                state=issue_state,
                labels=labels,
                body=str(item.get("body") or ""),
            )
        )

    return GitHubActivityResponse(
        repo_name=f"{owner}/{repo}",
        commits=commits,
        pull_requests=pull_requests,
        issues=issues,
    )


async def get_project_github_info(
    db: Session,
    project_id: int,
    user_id: int,
) -> GitHubRepositoryResponse:
    """Verify project access and fetch public GitHub metadata for its linked repository."""
    project = get_project_or_404(db, project_id)
    require_team_member(db, project.team_id, user_id)

    if not project.github_repo_url:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No GitHub repository URL is linked to this project.",
        )

    owner, repo = parse_github_owner_repo(project.github_repo_url)
    return await fetch_public_repository(owner, repo)


async def get_project_github_activity(
    db: Session,
    project_id: int,
    user_id: int,
    *,
    limit: int = 10,
) -> GitHubActivityResponse:
    """Verify project access and fetch recent GitHub commits, PRs, and issues."""
    project = get_project_or_404(db, project_id)
    require_team_member(db, project.team_id, user_id)

    if not project.github_repo_url:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No GitHub repository URL is linked to this project.",
        )

    owner, repo = parse_github_owner_repo(project.github_repo_url)
    return await fetch_public_github_activity(owner, repo, limit=limit)


async def get_project_github_activity_safe(
    project: Project,
    *,
    limit: int = 10,
) -> GitHubActivityResponse:
    """Best-effort GitHub activity fetch for AI enrichment (never fails on external GitHub errors)."""
    if not project.github_repo_url:
        return GitHubActivityResponse()
    try:
        owner, repo = parse_github_owner_repo(project.github_repo_url)
    except HTTPException:
        return GitHubActivityResponse()

    try:
        return await fetch_public_github_activity(owner, repo, limit=limit)
    except HTTPException as exc:
        logger.warning("Skipping GitHub activity enrichment for %s/%s: %s", owner, repo, exc.detail)
        return GitHubActivityResponse(repo_name=f"{owner}/{repo}")
