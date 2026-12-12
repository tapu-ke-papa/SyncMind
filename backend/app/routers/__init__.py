"""API route handlers."""

from app.routers.ai import project_ai_router, router as ai_router
from app.routers.auth import router as auth_router
from app.routers.github import router as github_router
from app.routers.messages import router as messages_router
from app.routers.projects import router as projects_router
from app.routers.tasks import router as tasks_router
from app.routers.teams import router as teams_router

__all__ = [
    "ai_router",
    "project_ai_router",
    "auth_router",
    "teams_router",
    "projects_router",
    "messages_router",
    "tasks_router",
    "github_router",
]
