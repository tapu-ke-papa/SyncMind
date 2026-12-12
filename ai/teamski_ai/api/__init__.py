"""FastAPI integration package for Teamski AI."""

from teamski_ai.api.main import app
from teamski_ai.api.router import router

__all__ = ["app", "router"]
