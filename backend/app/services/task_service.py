"""Task management business logic and team/creator permission checks."""

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.models.task import Task
from app.models.team_member import TeamMember
from app.models.user import User
from app.schemas.task import TaskCreateRequest, TaskPriority, TaskStatus, TaskUpdateRequest
from app.services.project_service import get_project_or_404
from app.services.team_service import require_team_member


def _get_project_task_or_404(
    db: Session,
    project_id: int,
    task_id: int,
) -> Task:
    """Fetch a Task belonging to project_id (with public assignee loaded) or raise HTTP 404."""
    task = db.scalar(
        select(Task)
        .options(selectinload(Task.assignee))
        .where(
            Task.id == task_id,
            Task.project_id == project_id,
        )
    )
    if task is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Task not found.",
        )
    return task


def _validate_assignee(
    db: Session,
    team_id: int,
    assigned_to: int | None,
) -> None:
    """Verify assigned_to references an existing user who belongs to the project's team."""
    if assigned_to is None:
        return

    user = db.get(User, assigned_to)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Assigned user not found.",
        )

    membership = db.scalar(
        select(TeamMember).where(
            TeamMember.team_id == team_id,
            TeamMember.user_id == assigned_to,
        )
    )
    if membership is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Assigned user must be a member of the project's team.",
        )


def create_task(
    db: Session,
    project_id: int,
    actor_user_id: int,
    payload: TaskCreateRequest,
) -> Task:
    """Create a task inside a project for a team member."""
    project = get_project_or_404(db, project_id)
    require_team_member(db, project.team_id, actor_user_id)
    _validate_assignee(db, project.team_id, payload.assigned_to)

    task = Task(
        project_id=project_id,
        created_by=actor_user_id,
        assigned_to=payload.assigned_to,
        title=payload.title,
        description=payload.description,
        status=payload.status.value,
        priority=payload.priority.value,
        due_date=payload.due_date,
    )
    db.add(task)
    db.commit()
    return _get_project_task_or_404(db, project_id, task.id)


def list_project_tasks(
    db: Session,
    project_id: int,
    user_id: int,
    *,
    status_filter: TaskStatus | None = None,
    assigned_to: int | None = None,
) -> list[Task]:
    """List tasks for a project (team members only), with optional status and assignee filters."""
    project = get_project_or_404(db, project_id)
    require_team_member(db, project.team_id, user_id)

    stmt = (
        select(Task)
        .options(selectinload(Task.assignee))
        .where(Task.project_id == project_id)
    )
    if status_filter is not None:
        stmt = stmt.where(Task.status == status_filter.value)
    if assigned_to is not None:
        stmt = stmt.where(Task.assigned_to == assigned_to)

    stmt = stmt.order_by(Task.created_at.desc(), Task.id.desc())
    return list(db.scalars(stmt).all())


def get_task_detail(
    db: Session,
    project_id: int,
    task_id: int,
    user_id: int,
) -> Task:
    """Return task details for a member of the project's team."""
    project = get_project_or_404(db, project_id)
    require_team_member(db, project.team_id, user_id)
    return _get_project_task_or_404(db, project_id, task_id)


def update_task(
    db: Session,
    project_id: int,
    task_id: int,
    actor_user_id: int,
    payload: TaskUpdateRequest,
) -> Task:
    """Allow a team owner or the task creator to partially update a task."""
    project = get_project_or_404(db, project_id)
    membership = require_team_member(db, project.team_id, actor_user_id)
    task = _get_project_task_or_404(db, project_id, task_id)

    if membership.role != "owner" and task.created_by != actor_user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the task creator or a team owner can update this task.",
        )

    updates = payload.model_dump(exclude_unset=True)
    if "assigned_to" in updates:
        _validate_assignee(db, project.team_id, updates["assigned_to"])

    for field, value in updates.items():
        if isinstance(value, (TaskStatus, TaskPriority)):
            value = value.value
        setattr(task, field, value)

    db.commit()
    return _get_project_task_or_404(db, project_id, task.id)


def delete_task(
    db: Session,
    project_id: int,
    task_id: int,
    actor_user_id: int,
) -> None:
    """Allow a team owner or the task creator to delete a task."""
    project = get_project_or_404(db, project_id)
    membership = require_team_member(db, project.team_id, actor_user_id)
    task = _get_project_task_or_404(db, project_id, task_id)

    if membership.role != "owner" and task.created_by != actor_user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the task creator or a team owner can delete this task.",
        )

    db.delete(task)
    db.commit()
