"""Project management API routes."""

from fastapi import APIRouter, Query, Response, status

from app.dependencies.auth import CurrentUser
from app.dependencies.db import DbSession
from app.schemas.project import (
    ProjectCreateRequest,
    ProjectDetailResponse,
    ProjectResponse,
    ProjectUpdateRequest,
)
from app.services.project_service import (
    create_project,
    delete_project,
    get_project_detail,
    list_user_projects,
    update_project,
)

router = APIRouter(prefix="/projects", tags=["Projects"])


@router.post(
    "/",
    response_model=ProjectResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_new_project(
    payload: ProjectCreateRequest,
    current_user: CurrentUser,
    db: DbSession,
) -> ProjectResponse:
    """Create a new project for a team the authenticated user belongs to."""
    project = create_project(db, current_user.id, payload)
    return ProjectResponse.model_validate(project)


@router.get("/", response_model=list[ProjectResponse])
def list_projects(
    current_user: CurrentUser,
    db: DbSession,
    team_id: int | None = Query(default=None, gt=0),
) -> list[ProjectResponse]:
    """List projects belonging to teams the authenticated user is a member of."""
    projects = list_user_projects(db, current_user.id, team_id=team_id)
    return [ProjectResponse.model_validate(project) for project in projects]


@router.get("/{project_id}", response_model=ProjectDetailResponse)
def read_project(
    project_id: int,
    current_user: CurrentUser,
    db: DbSession,
) -> ProjectDetailResponse:
    """Return project details and team information for a member of the project's team."""
    project = get_project_detail(db, project_id, current_user.id)
    return ProjectDetailResponse.model_validate(project)


@router.put("/{project_id}", response_model=ProjectResponse)
def update_existing_project(
    project_id: int,
    payload: ProjectUpdateRequest,
    current_user: CurrentUser,
    db: DbSession,
) -> ProjectResponse:
    """Allow a team owner to update project details."""
    project = update_project(db, project_id, current_user.id, payload)
    return ProjectResponse.model_validate(project)


@router.delete(
    "/{project_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def delete_existing_project(
    project_id: int,
    current_user: CurrentUser,
    db: DbSession,
) -> Response:
    """Allow a team owner to delete a project."""
    delete_project(db, project_id, current_user.id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
