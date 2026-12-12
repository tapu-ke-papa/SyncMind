"""GitHub integration routes for projects."""

from fastapi import APIRouter, Query

from app.dependencies.auth import CurrentUser
from app.dependencies.db import DbSession
from app.schemas.github import GitHubActivityResponse, GitHubRepositoryResponse
from app.services.github_service import get_project_github_activity, get_project_github_info

router = APIRouter(prefix="/projects/{project_id}/github", tags=["GitHub"])


@router.get("", response_model=GitHubRepositoryResponse)
async def read_project_github_repository(
    project_id: int,
    current_user: CurrentUser,
    db: DbSession,
) -> GitHubRepositoryResponse:
    """Fetch public GitHub repository metadata for a project (team members only)."""
    return await get_project_github_info(db, project_id, current_user.id)


@router.get("/activity", response_model=GitHubActivityResponse)
async def read_project_github_activity(
    project_id: int,
    current_user: CurrentUser,
    db: DbSession,
    limit: int = Query(default=10, ge=1, le=30),
) -> GitHubActivityResponse:
    """Fetch recent GitHub commits, pull requests, and issues for a project."""
    return await get_project_github_activity(db, project_id, current_user.id, limit=limit)
