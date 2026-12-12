"""Team management API routes."""

from fastapi import APIRouter, Response, status

from app.dependencies.auth import CurrentUser
from app.dependencies.db import DbSession
from app.schemas.team import (
    TeamCreateRequest,
    TeamDetailResponse,
    TeamMemberAddRequest,
    TeamMemberResponse,
    TeamSummaryResponse,
)
from app.services.team_service import (
    add_team_member,
    create_team,
    get_team_detail,
    list_user_teams,
    remove_team_member,
)

router = APIRouter(prefix="/teams", tags=["Teams"])


@router.post(
    "/",
    response_model=TeamSummaryResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_new_team(
    payload: TeamCreateRequest,
    current_user: CurrentUser,
    db: DbSession,
) -> TeamSummaryResponse:
    """Create a new team and assign the authenticated user as owner."""
    return create_team(db, current_user, payload)


@router.get("/", response_model=list[TeamSummaryResponse])
def list_my_teams(
    current_user: CurrentUser,
    db: DbSession,
) -> list[TeamSummaryResponse]:
    """List teams the authenticated user belongs to along with their role."""
    return list_user_teams(db, current_user.id)


@router.get("/{team_id}", response_model=TeamDetailResponse)
def read_team(
    team_id: int,
    current_user: CurrentUser,
    db: DbSession,
) -> TeamDetailResponse:
    """Return team details and members for a member of the team."""
    return get_team_detail(db, team_id, current_user.id)


@router.post(
    "/{team_id}/members",
    response_model=TeamMemberResponse,
    status_code=status.HTTP_201_CREATED,
)
def add_member_to_team(
    team_id: int,
    payload: TeamMemberAddRequest,
    current_user: CurrentUser,
    db: DbSession,
) -> TeamMemberResponse:
    """Allow a team owner to add an existing user by email as a member."""
    return add_team_member(db, team_id, current_user.id, payload.email)


@router.delete(
    "/{team_id}/members/{user_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def delete_team_member(
    team_id: int,
    user_id: int,
    current_user: CurrentUser,
    db: DbSession,
) -> Response:
    """Allow a team owner to remove a member from the team."""
    remove_team_member(db, team_id, current_user.id, user_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
