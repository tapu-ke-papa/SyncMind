"""Team management business logic and permission checks."""

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from app.models.team import Team
from app.models.team_member import TeamMember
from app.models.user import User
from app.schemas.team import (
    TeamCreateRequest,
    TeamDetailResponse,
    TeamMemberResponse,
    TeamSummaryResponse,
)


def get_team_or_404(db: Session, team_id: int) -> Team:
    """Fetch a Team by ID or raise HTTP 404."""
    team = db.get(Team, team_id)
    if team is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Team not found.",
        )
    return team


def _get_membership(db: Session, team_id: int, user_id: int) -> TeamMember | None:
    """Return the TeamMember row for a user in a team, if present."""
    return db.scalar(
        select(TeamMember).where(
            TeamMember.team_id == team_id,
            TeamMember.user_id == user_id,
        )
    )


def require_team_member(db: Session, team_id: int, user_id: int) -> TeamMember:
    """Ensure the user belongs to the team or raise HTTP 403."""
    membership = _get_membership(db, team_id, user_id)
    if membership is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not a member of this team.",
        )
    return membership


def require_team_owner(db: Session, team_id: int, user_id: int) -> TeamMember:
    """Ensure the user is an owner of the team or raise HTTP 403."""
    membership = require_team_member(db, team_id, user_id)
    if membership.role != "owner":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only team owners can perform this action.",
        )
    return membership


def _to_member_response(membership: TeamMember) -> TeamMemberResponse:
    """Convert a TeamMember ORM object into a public TeamMemberResponse."""
    return TeamMemberResponse(
        user_id=membership.user.id,
        username=membership.user.username,
        email=membership.user.email,
        role=membership.role,
        joined_at=membership.joined_at,
    )


def create_team(db: Session, owner: User, payload: TeamCreateRequest) -> TeamSummaryResponse:
    """Create a team and assign the creator as its owner."""
    team = Team(name=payload.name, description=payload.description)
    db.add(team)
    db.flush()

    membership = TeamMember(user_id=owner.id, team_id=team.id, role="owner")
    db.add(membership)
    db.commit()
    db.refresh(team)
    db.refresh(membership)

    return TeamSummaryResponse(
        id=team.id,
        name=team.name,
        description=team.description,
        role=membership.role,
        created_at=team.created_at,
    )


def list_user_teams(db: Session, user_id: int) -> list[TeamSummaryResponse]:
    """Return all teams the given user belongs to along with their role."""
    rows = db.execute(
        select(Team, TeamMember.role)
        .join(TeamMember, TeamMember.team_id == Team.id)
        .where(TeamMember.user_id == user_id)
        .order_by(Team.created_at.desc(), Team.id.desc())
    ).all()

    return [
        TeamSummaryResponse(
            id=team.id,
            name=team.name,
            description=team.description,
            role=role,
            created_at=team.created_at,
        )
        for team, role in rows
    ]


def get_team_detail(db: Session, team_id: int, user_id: int) -> TeamDetailResponse:
    """Return team details and member list for an authenticated team member."""
    team = db.scalar(
        select(Team)
        .options(selectinload(Team.members).selectinload(TeamMember.user))
        .where(Team.id == team_id)
    )
    if team is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Team not found.",
        )

    caller_membership = next((m for m in team.members if m.user_id == user_id), None)
    if caller_membership is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not a member of this team.",
        )

    sorted_members = sorted(team.members, key=lambda m: (m.joined_at, m.id))
    return TeamDetailResponse(
        id=team.id,
        name=team.name,
        description=team.description,
        role=caller_membership.role,
        created_at=team.created_at,
        members=[_to_member_response(member) for member in sorted_members],
    )


def add_team_member(
    db: Session,
    team_id: int,
    actor_user_id: int,
    member_email: str,
) -> TeamMemberResponse:
    """Allow a team owner to add an existing user by email with role='member'."""
    get_team_or_404(db, team_id)
    require_team_owner(db, team_id, actor_user_id)

    normalized_email = member_email.strip().lower()
    target_user = db.scalar(
        select(User).where(func.lower(User.email) == normalized_email)
    )
    if target_user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found.",
        )

    if _get_membership(db, team_id, target_user.id) is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="User is already a member of this team.",
        )

    membership = TeamMember(user_id=target_user.id, team_id=team_id, role="member")
    db.add(membership)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="User is already a member of this team.",
        ) from exc

    db.refresh(membership)
    return TeamMemberResponse(
        user_id=target_user.id,
        username=target_user.username,
        email=target_user.email,
        role=membership.role,
        joined_at=membership.joined_at,
    )


def remove_team_member(
    db: Session,
    team_id: int,
    actor_user_id: int,
    target_user_id: int,
) -> None:
    """Allow a team owner to remove a member, preventing removal of the sole owner."""
    get_team_or_404(db, team_id)
    require_team_owner(db, team_id, actor_user_id)

    target_membership = _get_membership(db, team_id, target_user_id)
    if target_membership is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Team member not found.",
        )

    if target_user_id == actor_user_id and target_membership.role == "owner":
        owner_count = db.scalar(
            select(func.count())
            .select_from(TeamMember)
            .where(
                TeamMember.team_id == team_id,
                TeamMember.role == "owner",
            )
        )
        if (owner_count or 0) <= 1:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot remove yourself because you are the only owner of the team.",
            )

    db.delete(target_membership)
    db.commit()
