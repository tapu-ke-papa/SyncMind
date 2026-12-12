"""Standalone FastAPI application for running Teamski AI as a microservice."""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from teamski_ai.api.router import router as ai_router

app = FastAPI(
    title="Teamski AI Service",
    description="Shared-context AI assistant, GitHub reviewer, and project planner for hackathon teams.",
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(ai_router)


@app.get("/")
async def root() -> dict[str, str]:
    """Root info endpoint."""
    return {
        "service": "Teamski AI Module",
        "docs": "/docs",
        "health": "/ai/health",
    }
