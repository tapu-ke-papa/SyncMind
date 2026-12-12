"""AI service foundation and project AI chat routes."""

from typing import Annotated

from fastapi import APIRouter, Depends
from fastapi.responses import JSONResponse

from app.dependencies.auth import CurrentUser
from app.dependencies.db import DbSession
from app.schemas.ai import AIChatRequest, AIChatResponse, AIHealthResponse
from app.services.ai_chat_service import (
    AIChatProvider,
    get_ai_chat_provider,
    send_project_ai_chat,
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
