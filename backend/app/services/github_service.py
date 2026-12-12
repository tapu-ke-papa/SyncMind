"""Service for fetching public GitHub repository metadata via GitHub REST API."""

from urllib.parse import urlparse

import httpx
from fastapi import HTTPException, status
from pydantic import ValidationError
from sqlalchemy.orm import Session

from app.schemas.github import GitHubRepositoryResponse
from app.services.project_service import get_project_or_404
from app.services.team_service import require_team_member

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
