"""Project management business logic and team-based permission checks."""

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.models.project import Project
from app.models.team_member import TeamMember
from app.schemas.project import ProjectCreateRequest, ProjectUpdateRequest
from app.services.team_service import (
    get_team_or_404,
    require_team_member,
    require_team_owner,
)


def get_project_or_404(
    db: Session,
    project_id: int,
    *,
    include_team: bool = False,
) -> Project:
    """Fetch a Project by ID (optionally eager-loading Team) or raise HTTP 404."""
    stmt = select(Project).where(Project.id == project_id)
    if include_team:
        stmt = stmt.options(selectinload(Project.team))
    project = db.scalar(stmt)
    if project is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found.",
        )
    return project


def create_project(
    db: Session,
    actor_user_id: int,
    payload: ProjectCreateRequest,
) -> Project:
    """Create a project inside a team after verifying the user belongs to that team."""
    get_team_or_404(db, payload.team_id)
    require_team_member(db, payload.team_id, actor_user_id)

    project = Project(
        team_id=payload.team_id,
        name=payload.name,
        description=payload.description,
        github_repo_url=payload.github_repo_url,
    )
    db.add(project)
    db.commit()
    db.refresh(project)
    return project


def list_user_projects(
    db: Session,
    user_id: int,
    team_id: int | None = None,
) -> list[Project]:
    """Return projects belonging to teams the user is a member of, optionally filtered by team_id."""
    if team_id is not None:
        get_team_or_404(db, team_id)
        require_team_member(db, team_id, user_id)
        stmt = (
            select(Project)
            .where(Project.team_id == team_id)
            .order_by(Project.created_at.desc(), Project.id.desc())
        )
        return list(db.scalars(stmt).all())

    stmt = (
        select(Project)
        .join(TeamMember, TeamMember.team_id == Project.team_id)
        .where(TeamMember.user_id == user_id)
        .order_by(Project.created_at.desc(), Project.id.desc())
    )
    return list(db.scalars(stmt).all())


def get_project_detail(
    db: Session,
    project_id: int,
    user_id: int,
) -> Project:
    """Return project details and team information for a member of the project's team."""
    project = get_project_or_404(db, project_id, include_team=True)
    require_team_member(db, project.team_id, user_id)
    return project


def update_project(
    db: Session,
    project_id: int,
    actor_user_id: int,
    payload: ProjectUpdateRequest,
) -> Project:
    """Allow a team owner to update a project's name, description, or GitHub URL."""
    project = get_project_or_404(db, project_id)
    require_team_owner(db, project.team_id, actor_user_id)

    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        setattr(project, field, value)

    db.commit()
    db.refresh(project)
    return project


def delete_project(
    db: Session,
    project_id: int,
    actor_user_id: int,
) -> None:
    """Allow a team owner to delete a project."""
    project = get_project_or_404(db, project_id)
    require_team_owner(db, project.team_id, actor_user_id)

    db.delete(project)
    db.commit()
