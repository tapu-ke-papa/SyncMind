"""AI service foundation and project AI intelligence routes."""

from typing import Annotated

from fastapi import APIRouter, Body, Depends
from fastapi.responses import JSONResponse

from app.dependencies.auth import CurrentUser
from app.dependencies.db import DbSession
from app.schemas.ai import (
    AIChatRequest,
    AIChatResponse,
    AICodeChangeExplanationResponse,
    AIDiscussionSummaryResponse,
    AIExplainCodeChangesRequest,
    AIGenerateTasksRequest,
    AIHealthResponse,
    AIMissingComponentsResponse,
    AIProgressAnalysisResponse,
    AISummarizeRequest,
    AISyncContextRequest,
    AISyncContextResponse,
    AITaskSuggestionResponse,
)
from app.services.ai_chat_service import (
    AIChatProvider,
    analyze_project_ai_progress,
    detect_project_ai_gaps,
    explain_project_github_changes,
    generate_project_ai_tasks,
    get_ai_chat_provider,
    send_project_ai_chat,
    summarize_project_discussions,
    sync_project_ai_context,
)
from app.services.ai_service import check_ai_service_health

router = APIRouter(prefix="/ai", tags=["AI"])
project_ai_router = APIRouter(prefix="/projects/{project_id}/ai", tags=["AI"])


@router.get("/health", response_model=AIHealthResponse)
async def ai_health_check(_current_user: CurrentUser) -> JSONResponse:
    """Check whether the configured external AI service is reachable (authenticated)."""
    http_status, health = await check_ai_service_health()
    return JSONResponse(
        status_code=http_status,
        content=health.model_dump(mode="json"),
    )


@project_ai_router.post("/context", response_model=AISyncContextResponse)
async def project_ai_sync_context(
    project_id: int,
    current_user: CurrentUser,
    db: DbSession,
    payload: AISyncContextRequest | None = Body(default=None),
) -> AISyncContextResponse:
    """Sync project context (and optional GitHub activity) to Person 3's AI memory."""
    return await sync_project_ai_context(db, project_id, current_user, payload)


@project_ai_router.post("/chat", response_model=AIChatResponse)
async def project_ai_chat(
    project_id: int,
    payload: AIChatRequest,
    current_user: CurrentUser,
    db: DbSession,
    provider: Annotated[AIChatProvider, Depends(get_ai_chat_provider)],
) -> AIChatResponse:
    """Send a project-scoped message to Person 3's AI service (team members only)."""
    return await send_project_ai_chat(
        db,
        project_id,
        current_user,
        payload,
        provider=provider,
    )


@project_ai_router.post("/summarize", response_model=AIDiscussionSummaryResponse)
async def project_ai_summarize(
    project_id: int,
    current_user: CurrentUser,
    db: DbSession,
    payload: AISummarizeRequest | None = Body(default=None),
) -> AIDiscussionSummaryResponse:
    """Summarize team discussions for a project."""
    return await summarize_project_discussions(db, project_id, current_user, payload)


@project_ai_router.post("/tasks/generate", response_model=AITaskSuggestionResponse)
async def project_ai_generate_tasks(
    project_id: int,
    current_user: CurrentUser,
    db: DbSession,
    payload: AIGenerateTasksRequest | None = Body(default=None),
) -> AITaskSuggestionResponse:
    """Generate role-aware task suggestions (and optionally save them to PostgreSQL)."""
    return await generate_project_ai_tasks(db, project_id, current_user, payload)


@project_ai_router.post("/progress", response_model=AIProgressAnalysisResponse)
async def project_ai_progress(
    project_id: int,
    current_user: CurrentUser,
    db: DbSession,
) -> AIProgressAnalysisResponse:
    """Analyze project completion, blockers, and next steps."""
    return await analyze_project_ai_progress(db, project_id, current_user)


@project_ai_router.post("/github/explain", response_model=AICodeChangeExplanationResponse)
async def project_ai_explain_github(
    project_id: int,
    current_user: CurrentUser,
    db: DbSession,
    payload: AIExplainCodeChangesRequest | None = Body(default=None),
) -> AICodeChangeExplanationResponse:
    """Explain recent GitHub commits/PRs or raw diffs across team roles."""
    return await explain_project_github_changes(db, project_id, current_user, payload)


@project_ai_router.post("/gaps", response_model=AIMissingComponentsResponse)
async def project_ai_gaps(
    project_id: int,
    current_user: CurrentUser,
    db: DbSession,
) -> AIMissingComponentsResponse:
    """Detect missing components, unaddressed requirements, and integration gaps."""
    return await detect_project_ai_gaps(db, project_id, current_user)
