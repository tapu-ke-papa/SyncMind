"""AI chat and project intelligence service integrating with Person 3's AI module."""

from typing import Any, Protocol, TypeVar

from fastapi import HTTPException, status
from pydantic import BaseModel, ValidationError
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.models.message import Message
from app.models.project import Project
from app.models.task import Task
from app.models.team_member import TeamMember
from app.models.user import User
from app.schemas.ai import (
    AIChatContextPayload,
    AIChatDiscussionItem,
    AIChatRequest,
    AIChatResponse,
    AIChatTaskItem,
    AICodeChangeExplanationResponse,
    AIDiscussionSummaryResponse,
    AIExplainCodeChangesRequest,
    AIGenerateTasksRequest,
    AIGitHubActivityContext,
    AIMissingComponentsResponse,
    AIProgressAnalysisResponse,
    AISummarizeRequest,
    AISyncContextRequest,
    AISyncContextResponse,
    AITaskSuggestionResponse,
    AIUpstreamChatRequest,
    AIUserRole,
)
from app.services.ai_service import request_ai_service
from app.services.github_service import (
    get_project_github_activity_safe,
    parse_github_owner_repo,
)
from app.services.project_service import get_project_or_404
from app.services.team_service import require_team_member

_TModel = TypeVar("_TModel", bound=BaseModel)

_MAX_CONTEXT_MESSAGES = 50
_MAX_CONTEXT_TASKS = 50

_ROLE_MAPPING: dict[str, AIUserRole] = {
    "frontend": AIUserRole.FRONTEND,
    "fe": AIUserRole.FRONTEND,
    "ui": AIUserRole.FRONTEND,
    "ux": AIUserRole.FRONTEND,
    "backend": AIUserRole.BACKEND,
    "be": AIUserRole.BACKEND,
    "api": AIUserRole.BACKEND,
    "server": AIUserRole.BACKEND,
    "ai/ml": AIUserRole.AI_ML,
    "ai": AIUserRole.AI_ML,
    "ml": AIUserRole.AI_ML,
    "ai_ml": AIUserRole.AI_ML,
    "database": AIUserRole.DATABASE,
    "db": AIUserRole.DATABASE,
    "sql": AIUserRole.DATABASE,
    "postgres": AIUserRole.DATABASE,
    "postgresql": AIUserRole.DATABASE,
    "integration/testing": AIUserRole.INTEGRATION_TESTING,
    "integration": AIUserRole.INTEGRATION_TESTING,
    "testing": AIUserRole.INTEGRATION_TESTING,
    "test": AIUserRole.INTEGRATION_TESTING,
    "qa": AIUserRole.INTEGRATION_TESTING,
    "general": AIUserRole.GENERAL,
    "owner": AIUserRole.GENERAL,
    "member": AIUserRole.GENERAL,
}

_VALID_DB_PRIORITIES = {"low", "medium", "high"}


def map_team_role_to_ai_role(team_role: str) -> AIUserRole:
    """Map a TeamMember.role string to one of Person 3's valid AIUserRole enum values."""
    normalized = team_role.strip().lower()
    return _ROLE_MAPPING.get(normalized, AIUserRole.GENERAL)


def _format_ai_project_id(project_id: int) -> str:
    """Format numeric SyncMind project ID into Person 3's string format (`proj-<id>`)."""
    return f"proj-{project_id}"


def build_project_ai_context(
    db: Session,
    project: Project,
    *,
    channel_id: str = "general",
) -> AIChatContextPayload:
    """
    Build AI chat context strictly scoped to the requested project.

    Includes project details, recent discussions/messages, tasks, and parsed GitHub repo name
    formatted to match Person 3's `ProjectContext`, `ChatMessage`, and `TaskItem` contracts,
    without exposing passwords, secrets, or unrelated projects.
    """
    member_roles: dict[int, str] = dict(
        db.execute(
            select(TeamMember.user_id, TeamMember.role).where(
                TeamMember.team_id == project.team_id
            )
        ).all()
    )

    recent_messages = list(
        db.scalars(
            select(Message)
            .options(selectinload(Message.user))
            .where(Message.project_id == project.id)
            .order_by(Message.created_at.desc(), Message.id.desc())
            .limit(_MAX_CONTEXT_MESSAGES)
        ).all()
    )
    recent_messages.reverse()

    discussions = [
        AIChatDiscussionItem(
            id=str(msg.id),
            channel_id=channel_id,
            author=msg.user.username,
            role=map_team_role_to_ai_role(member_roles.get(msg.user_id, "general")),
            content=msg.content,
            is_ai=False,
            timestamp=msg.created_at,
        )
        for msg in recent_messages
    ]

    project_tasks = list(
        db.scalars(
            select(Task)
            .options(selectinload(Task.assignee))
            .where(Task.project_id == project.id)
            .order_by(Task.created_at.desc(), Task.id.desc())
            .limit(_MAX_CONTEXT_TASKS)
        ).all()
    )

    tasks = [
        AIChatTaskItem(
            id=str(task.id),
            title=task.title,
            description=task.description or "",
            status=task.status,
            priority=task.priority,
            assignee=task.assignee.username if task.assignee else None,
            role=map_team_role_to_ai_role(
                member_roles.get(task.assigned_to, "general")
                if task.assigned_to is not None
                else "general"
            ),
        )
        for task in project_tasks
    ]

    repo_name = ""
    if project.github_repo_url:
        try:
            owner, repo = parse_github_owner_repo(project.github_repo_url)
            repo_name = f"{owner}/{repo}"
        except HTTPException:
            repo_name = ""

    return AIChatContextPayload(
        project_id=_format_ai_project_id(project.id),
        project_name=project.name,
        description=project.description or "",
        architecture_notes="FastAPI + PostgreSQL + SQLAlchemy",
        requirements=[],
        discussions=discussions,
        tasks=tasks,
        github_activity=AIGitHubActivityContext(
            repo_name=repo_name,
            commits=[],
            pull_requests=[],
            issues=[],
        ),
    )


async def _build_enriched_context(
    db: Session,
    project: Project,
    *,
    channel_id: str = "general",
    include_github_activity: bool = False,
) -> AIChatContextPayload:
    """Build scoped project context and optionally attach live GitHub commits/PRs/issues."""
    context = build_project_ai_context(db, project, channel_id=channel_id)
    if include_github_activity and project.github_repo_url:
        gh = await get_project_github_activity_safe(project)
        context = context.model_copy(
            update={
                "github_activity": AIGitHubActivityContext(
                    repo_name=gh.repo_name or context.github_activity.repo_name,
                    commits=[c.model_dump(mode="json") for c in gh.commits],
                    pull_requests=[pr.model_dump(mode="json") for pr in gh.pull_requests],
                    issues=[issue.model_dump(mode="json") for issue in gh.issues],
                )
            }
        )
    return context


async def _post_to_ai_service(
    path: str,
    payload: dict[str, Any],
    response_model: type[_TModel],
) -> _TModel:
    """POST JSON payload to Person 3's AI service and validate the typed response."""
    raw_response = await request_ai_service("POST", path, json=payload)
    if not isinstance(raw_response, dict):
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="AI service returned an unexpected response format.",
        )
    try:
        return response_model.model_validate(raw_response)
    except ValidationError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="AI service returned an unexpected response format.",
        ) from exc


class AIChatProvider(Protocol):
    """Internal interface for sending an upstream chat request to the AI service."""

    async def chat(self, upstream_request: AIUpstreamChatRequest) -> AIChatResponse:
        """Send a chat request and return the validated AI response."""


class RemoteAIChatProvider:
    """Real AI chat provider communicating with Person 3's `POST /ai/chat` endpoint."""

    async def chat(self, upstream_request: AIUpstreamChatRequest) -> AIChatResponse:
        """POST the request payload to Person 3's AI service and validate the JSON response."""
        return await _post_to_ai_service(
            "/ai/chat",
            upstream_request.model_dump(mode="json"),
            AIChatResponse,
        )


def get_ai_chat_provider() -> AIChatProvider:
    """Return the active AI chat provider (Person 3's remote AI service)."""
    return RemoteAIChatProvider()


async def send_project_ai_chat(
    db: Session,
    project_id: int,
    actor: User,
    payload: AIChatRequest,
    *,
    provider: AIChatProvider | None = None,
) -> AIChatResponse:
    """
    Verify project membership, build scoped project context, and send chat to Person 3's AI service.
    """
    project = get_project_or_404(db, project_id)
    membership = require_team_member(db, project.team_id, actor.id)

    ai_project_id = _format_ai_project_id(project.id)
    context = build_project_ai_context(db, project, channel_id=payload.channel_id)
    upstream_request = AIUpstreamChatRequest(
        project_id=ai_project_id,
        channel_id=payload.channel_id,
        user_name=actor.username,
        user_role=map_team_role_to_ai_role(membership.role),
        question=payload.question,
        save_to_memory=payload.save_to_memory,
        context=context,
    )

    active_provider = provider or get_ai_chat_provider()
    try:
        return await active_provider.chat(upstream_request)
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="AI chat provider failed to generate a response.",
        ) from exc


async def sync_project_ai_context(
    db: Session,
    project_id: int,
    actor: User,
    payload: AISyncContextRequest | None = None,
) -> AISyncContextResponse:
    """Sync scoped project context (and optional GitHub activity) to Person 3's AI memory."""
    project = get_project_or_404(db, project_id)
    require_team_member(db, project.team_id, actor.id)

    req = payload or AISyncContextRequest()
    context = await _build_enriched_context(
        db,
        project,
        channel_id=req.channel_id,
        include_github_activity=req.include_github_activity,
    )
    await _post_to_ai_service(
        "/ai/context",
        context.model_dump(mode="json"),
        AIChatContextPayload,
    )
    return AISyncContextResponse(
        project_id=context.project_id,
        project_name=context.project_name,
        synced=True,
    )


async def summarize_project_discussions(
    db: Session,
    project_id: int,
    actor: User,
    payload: AISummarizeRequest | None = None,
) -> AIDiscussionSummaryResponse:
    """Summarize project discussions via Person 3's `POST /ai/summarize` endpoint."""
    project = get_project_or_404(db, project_id)
    require_team_member(db, project.team_id, actor.id)

    req = payload or AISummarizeRequest()
    context = build_project_ai_context(db, project, channel_id=req.channel_id)
    upstream_payload = {
        "project_id": context.project_id,
        "channel_id": req.channel_id,
        "context": context.model_dump(mode="json"),
    }
    return await _post_to_ai_service(
        "/ai/summarize",
        upstream_payload,
        AIDiscussionSummaryResponse,
    )


async def generate_project_ai_tasks(
    db: Session,
    project_id: int,
    actor: User,
    payload: AIGenerateTasksRequest | None = None,
) -> AITaskSuggestionResponse:
    """Generate AI task suggestions via `POST /ai/tasks/generate`, optionally saving to DB."""
    project = get_project_or_404(db, project_id)
    require_team_member(db, project.team_id, actor.id)

    req = payload or AIGenerateTasksRequest()
    context = build_project_ai_context(db, project)
    upstream_payload = {
        "project_id": context.project_id,
        "focus_area": req.focus_area,
        "max_tasks": req.max_tasks,
        "context": context.model_dump(mode="json"),
    }
    result = await _post_to_ai_service(
        "/ai/tasks/generate",
        upstream_payload,
        AITaskSuggestionResponse,
    )

    created_ids: list[int] = []
    if req.auto_create and result.tasks:
        for item in result.tasks:
            normalized_priority = item.priority.strip().lower()
            if normalized_priority not in _VALID_DB_PRIORITIES:
                normalized_priority = "medium"
            task = Task(
                project_id=project.id,
                created_by=actor.id,
                title=item.title[:200],
                description=item.description,
                status="todo",
                priority=normalized_priority,
            )
            db.add(task)
            db.flush()
            created_ids.append(task.id)
        db.commit()

    return result.model_copy(update={"created_task_ids": created_ids})


async def analyze_project_ai_progress(
    db: Session,
    project_id: int,
    actor: User,
) -> AIProgressAnalysisResponse:
    """Analyze project progress via Person 3's `POST /ai/progress` endpoint."""
    project = get_project_or_404(db, project_id)
    require_team_member(db, project.team_id, actor.id)

    context = build_project_ai_context(db, project)
    return await _post_to_ai_service(
        "/ai/progress",
        {
            "project_id": context.project_id,
            "context": context.model_dump(mode="json"),
        },
        AIProgressAnalysisResponse,
    )


async def explain_project_github_changes(
    db: Session,
    project_id: int,
    actor: User,
    payload: AIExplainCodeChangesRequest | None = None,
) -> AICodeChangeExplanationResponse:
    """Explain GitHub commits/PRs/diffs via Person 3's `POST /ai/github/explain` endpoint."""
    project = get_project_or_404(db, project_id)
    require_team_member(db, project.team_id, actor.id)

    req = payload or AIExplainCodeChangesRequest()
    context = await _build_enriched_context(
        db,
        project,
        include_github_activity=req.include_github_activity,
    )
    upstream_payload = {
        "project_id": context.project_id,
        "commits": context.github_activity.commits,
        "pull_requests": context.github_activity.pull_requests,
        "raw_diff": req.raw_diff,
        "context": context.model_dump(mode="json"),
    }
    return await _post_to_ai_service(
        "/ai/github/explain",
        upstream_payload,
        AICodeChangeExplanationResponse,
    )


async def detect_project_ai_gaps(
    db: Session,
    project_id: int,
    actor: User,
) -> AIMissingComponentsResponse:
    """Detect missing components via Person 3's `POST /ai/gaps` endpoint."""
    project = get_project_or_404(db, project_id)
    require_team_member(db, project.team_id, actor.id)

    context = build_project_ai_context(db, project)
    return await _post_to_ai_service(
        "/ai/gaps",
        {
            "project_id": context.project_id,
            "context": context.model_dump(mode="json"),
        },
        AIMissingComponentsResponse,
    )


__all__ = [
    "AIChatProvider",
    "RemoteAIChatProvider",
    "analyze_project_ai_progress",
    "build_project_ai_context",
    "detect_project_ai_gaps",
    "explain_project_github_changes",
    "generate_project_ai_tasks",
    "get_ai_chat_provider",
    "map_team_role_to_ai_role",
    "send_project_ai_chat",
    "summarize_project_discussions",
    "sync_project_ai_context",
]
