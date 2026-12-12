"""Task management API routes for projects."""

from fastapi import APIRouter, Query, Response, status

from app.dependencies.auth import CurrentUser
from app.dependencies.db import DbSession
from app.schemas.task import (
    TaskCreateRequest,
    TaskResponse,
    TaskStatus,
    TaskUpdateRequest,
)
from app.services.task_service import (
    create_task,
    delete_task,
    get_task_detail,
    list_project_tasks,
    update_task,
)

router = APIRouter(prefix="/projects/{project_id}/tasks", tags=["Tasks"])


@router.post(
    "",
    response_model=TaskResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_project_task(
    project_id: int,
    payload: TaskCreateRequest,
    current_user: CurrentUser,
    db: DbSession,
) -> TaskResponse:
    """Create a task inside a project (team members only)."""
    task = create_task(db, project_id, current_user.id, payload)
    return TaskResponse.model_validate(task)


@router.get("", response_model=list[TaskResponse])
def get_project_tasks(
    project_id: int,
    current_user: CurrentUser,
    db: DbSession,
    status_filter: TaskStatus | None = Query(default=None, alias="status"),
    assigned_to: int | None = Query(default=None, gt=0),
) -> list[TaskResponse]:
    """List tasks for a project with optional status and assigned_to filters."""
    tasks = list_project_tasks(
        db,
        project_id,
        current_user.id,
        status_filter=status_filter,
        assigned_to=assigned_to,
    )
    return [TaskResponse.model_validate(task) for task in tasks]


@router.get("/{task_id}", response_model=TaskResponse)
def read_project_task(
    project_id: int,
    task_id: int,
    current_user: CurrentUser,
    db: DbSession,
) -> TaskResponse:
    """Return details for a task inside a project (team members only)."""
    task = get_task_detail(db, project_id, task_id, current_user.id)
    return TaskResponse.model_validate(task)


@router.put("/{task_id}", response_model=TaskResponse)
def update_project_task(
    project_id: int,
    task_id: int,
    payload: TaskUpdateRequest,
    current_user: CurrentUser,
    db: DbSession,
) -> TaskResponse:
    """Partially update a task (team owner or task creator only)."""
    task = update_task(db, project_id, task_id, current_user.id, payload)
    return TaskResponse.model_validate(task)


@router.delete(
    "/{task_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def delete_project_task(
    project_id: int,
    task_id: int,
    current_user: CurrentUser,
    db: DbSession,
) -> Response:
    """Delete a task (team owner or task creator only)."""
    delete_task(db, project_id, task_id, current_user.id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
