"""Project messaging API routes."""

from fastapi import APIRouter, Query, Response, status

from app.dependencies.auth import CurrentUser
from app.dependencies.db import DbSession
from app.schemas.message import MessageCreateRequest, MessageResponse
from app.services.message_service import (
    create_message,
    delete_message,
    get_message_detail,
    list_project_messages,
)

router = APIRouter(prefix="/projects/{project_id}/messages", tags=["Messages"])


@router.post(
    "",
    response_model=MessageResponse,
    status_code=status.HTTP_201_CREATED,
)
def post_project_message(
    project_id: int,
    payload: MessageCreateRequest,
    current_user: CurrentUser,
    db: DbSession,
) -> MessageResponse:
    """Create a message inside a project (team members only)."""
    message = create_message(db, project_id, current_user, payload)
    return MessageResponse.model_validate(message)


@router.get("", response_model=list[MessageResponse])
def get_project_messages(
    project_id: int,
    current_user: CurrentUser,
    db: DbSession,
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
) -> list[MessageResponse]:
    """List paginated messages for a project, sorted oldest first."""
    messages = list_project_messages(
        db,
        project_id,
        current_user.id,
        limit=limit,
        offset=offset,
    )
    return [MessageResponse.model_validate(message) for message in messages]


@router.get("/{message_id}", response_model=MessageResponse)
def get_project_message(
    project_id: int,
    message_id: int,
    current_user: CurrentUser,
    db: DbSession,
) -> MessageResponse:
    """Get a single message belonging to the project."""
    message = get_message_detail(db, project_id, message_id, current_user.id)
    return MessageResponse.model_validate(message)


@router.delete(
    "/{message_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def delete_project_message(
    project_id: int,
    message_id: int,
    current_user: CurrentUser,
    db: DbSession,
) -> Response:
    """Delete a message (allowed for the message author or a team owner)."""
    delete_message(db, project_id, message_id, current_user.id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
