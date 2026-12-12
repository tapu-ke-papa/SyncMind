"""Tests for SyncMind backend root, health, and CORS endpoints."""

from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import app

client = TestClient(app)


def test_read_root() -> None:
    """GET / should return the running message."""
    response = client.get("/")
    assert response.status_code == 200
    assert response.json() == {"message": "SyncMind Backend Running"}


def test_health_check() -> None:
    """GET /health should return healthy status."""
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "healthy"}


def test_cors_preflight() -> None:
    """CORS preflight requests from configured origins should succeed."""
    response = client.options(
        "/health",
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert response.status_code == 200
    assert response.headers.get("access-control-allow-origin") == "http://localhost:5173"


def test_database_url_not_hardcoded() -> None:
    """Settings should not hardcode database credentials by default."""
    fresh_settings = Settings(_env_file=None)
    assert fresh_settings.POSTGRES_USER is None
    assert fresh_settings.POSTGRES_PASSWORD is None
    assert fresh_settings.sqlalchemy_database_url is None
