"""Project messaging business logic and permission checks."""

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.models.message import Message
from app.models.user import User
from app.schemas.message import MessageCreateRequest
from app.services.project_service import get_project_or_404
from app.services.team_service import require_team_member


def _get_project_message_or_404(
    db: Session,
    project_id: int,
    message_id: int,
) -> Message:
    """Fetch a Message belonging to project_id or raise HTTP 404."""
    message = db.scalar(
        select(Message)
        .options(selectinload(Message.user))
        .where(
            Message.id == message_id,
            Message.project_id == project_id,
        )
    )
    if message is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Message not found.",
        )
    return message


def create_message(
    db: Session,
    project_id: int,
    actor: User,
    payload: MessageCreateRequest,
) -> Message:
    """Create a message in a project for an authenticated team member."""
    project = get_project_or_404(db, project_id)
    require_team_member(db, project.team_id, actor.id)

    message = Message(
        project_id=project_id,
        user_id=actor.id,
        content=payload.content,
    )
    db.add(message)
    db.commit()
    return _get_project_message_or_404(db, project_id, message.id)


def list_project_messages(
    db: Session,
    project_id: int,
    user_id: int,
    *,
    limit: int = 50,
    offset: int = 0,
) -> list[Message]:
    """Return paginated project messages ordered oldest-first for a team member."""
    project = get_project_or_404(db, project_id)
    require_team_member(db, project.team_id, user_id)

    stmt = (
        select(Message)
        .options(selectinload(Message.user))
        .where(Message.project_id == project_id)
        .order_by(Message.created_at.asc(), Message.id.asc())
        .offset(offset)
        .limit(limit)
    )
    return list(db.scalars(stmt).all())


def get_message_detail(
    db: Session,
    project_id: int,
    message_id: int,
    user_id: int,
) -> Message:
    """Return a specific project message for a member of the project's team."""
    project = get_project_or_404(db, project_id)
    require_team_member(db, project.team_id, user_id)
    return _get_project_message_or_404(db, project_id, message_id)


def delete_message(
    db: Session,
    project_id: int,
    message_id: int,
    actor_user_id: int,
) -> None:
    """Allow the message author or a team owner to delete a message."""
    project = get_project_or_404(db, project_id)
    membership = require_team_member(db, project.team_id, actor_user_id)
    message = _get_project_message_or_404(db, project_id, message_id)

    if message.user_id != actor_user_id and membership.role != "owner":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the message author or a team owner can delete this message.",
        )

    db.delete(message)
    db.commit()
