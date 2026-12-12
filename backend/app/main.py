"""FastAPI application entry point for SyncMind."""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

import app.models  # noqa: F401
from app.core.config import settings
from app.core.database import Base, check_database_connection, get_engine
from app.routers import (
    ai_router,
    auth_router,
    github_router,
    messages_router,
    project_ai_router,
    projects_router,
    tasks_router,
    teams_router,
)


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    """Initialize database tables on startup before handling API requests."""
    Base.metadata.create_all(bind=get_engine())
    yield


app = FastAPI(
    title=settings.APP_NAME,
    debug=settings.DEBUG,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router)
app.include_router(teams_router)
app.include_router(projects_router)
app.include_router(messages_router)
app.include_router(tasks_router)
app.include_router(github_router)
app.include_router(ai_router)
app.include_router(project_ai_router)


@app.get("/")
def read_root() -> dict[str, str]:
    """Return a basic welcome message."""
    return {"message": "SyncMind Backend Running"}


@app.get("/health")
def health_check() -> dict[str, str]:
    """Return service health status."""
    return {"status": "healthy"}


@app.get("/health/db")
def database_health_check() -> JSONResponse:
    """Verify PostgreSQL connectivity via SELECT 1 and return clear status."""
    connected, detail = check_database_connection()
    if connected:
        return JSONResponse(
            status_code=status.HTTP_200_OK,
            content={"status": "connected", "database": "postgresql", "detail": detail},
        )
    return JSONResponse(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        content={"status": "disconnected", "database": "postgresql", "detail": detail},
    )
