"""Tests for AI service foundation configuration, HTTP helper, and GET /ai/health."""

from collections.abc import Generator

import httpx
import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.config import Settings, settings
from app.core.database import Base, get_db
from app.main import app
from app.services.ai_service import request_ai_service


@pytest.fixture
def ai_client(
    monkeypatch: pytest.MonkeyPatch,
) -> Generator[TestClient, None, None]:
    """Provide a TestClient backed by an isolated in-memory SQLite database."""
    monkeypatch.setattr(settings, "SECRET_KEY", "test-only-ai-secret-key-at-least-32-bytes")
    monkeypatch.setattr(settings, "JWT_ALGORITHM", "HS256")
    monkeypatch.setattr(settings, "ACCESS_TOKEN_EXPIRE_MINUTES", 30)
    monkeypatch.setattr(settings, "AI_SERVICE_URL", None)
    monkeypatch.setattr(settings, "AI_SERVICE_TIMEOUT_SECONDS", 5.0)

    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )

    @event.listens_for(engine, "connect")
    def _enable_sqlite_fks(dbapi_conn, _connection_record) -> None:
        cursor = dbapi_conn.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    monkeypatch.setattr("app.main.get_engine", lambda: engine)
    Base.metadata.create_all(bind=engine)

    def _override_get_db() -> Generator[Session, None, None]:
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = _override_get_db
    with TestClient(app) as client:
        yield client

    app.dependency_overrides.clear()
    Base.metadata.drop_all(bind=engine)
    engine.dispose()


def _register_and_login(client: TestClient) -> dict[str, str]:
    """Register a test user and return Bearer auth headers."""
    reg = client.post(
        "/auth/register",
        json={
            "username": "ai_tester",
            "email": "aitester@example.com",
            "password": "StrongPassword123",
        },
    )
    assert reg.status_code == 201
    login = client.post(
        "/auth/login",
        json={"email": "aitester@example.com", "password": "StrongPassword123"},
    )
    assert login.status_code == 200
    token = login.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def _mock_ai_transport(monkeypatch: pytest.MonkeyPatch, base_url: str, handler) -> None:
    """Patch ai_service.create_ai_http_client with an httpx.MockTransport."""
    transport = httpx.MockTransport(handler)
    monkeypatch.setattr(
        "app.services.ai_service.create_ai_http_client",
        lambda url=None: httpx.AsyncClient(
            base_url=url or base_url,
            transport=transport,
        ),
    )


def test_ai_settings_defaults_and_normalization() -> None:
    """AI settings should default to http://localhost:8001 and normalize empty AI_SERVICE_URL."""
    s_default = Settings(_env_file=None)
    assert s_default.AI_SERVICE_URL == "http://localhost:8001"
    assert s_default.AI_SERVICE_TIMEOUT_SECONDS == 10.0

    s_blank = Settings(_env_file=None, AI_SERVICE_URL="   ")
    assert s_blank.AI_SERVICE_URL is None

    s_trimmed = Settings(_env_file=None, AI_SERVICE_URL=" http://localhost:8001/ ", AI_SERVICE_TIMEOUT_SECONDS=15.0)
    assert s_trimmed.AI_SERVICE_URL == "http://localhost:8001"
    assert s_trimmed.AI_SERVICE_TIMEOUT_SECONDS == 15.0


def test_ai_health_requires_authentication(ai_client: TestClient) -> None:
    """GET /ai/health must return HTTP 401 when unauthenticated."""
    assert ai_client.get("/ai/health").status_code == 401


def test_ai_health_unconfigured_returns_503(ai_client: TestClient) -> None:
    """GET /ai/health distinguishes unconfigured AI service from healthy or unreachable."""
    headers = _register_and_login(ai_client)
    resp = ai_client.get("/ai/health", headers=headers)
    assert resp.status_code == 503
    assert resp.json() == {
        "status": "unconfigured",
        "configured": False,
        "reachable": False,
        "detail": "AI service URL is not configured.",
        "upstream_status_code": None,
        "upstream_payload": None,
    }


def test_ai_health_healthy_response(
    ai_client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """GET /ai/health probes /ai/health on the AI service and returns 200 when healthy."""
    headers = _register_and_login(ai_client)
    monkeypatch.setattr(settings, "AI_SERVICE_URL", "http://localhost:8001")
    captured_paths: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        captured_paths.append(request.url.path)
        return httpx.Response(200, json={"status": "ok", "service": "teamski_ai"})

    _mock_ai_transport(monkeypatch, "http://localhost:8001", handler)

    resp = ai_client.get("/ai/health", headers=headers)
    assert resp.status_code == 200
    assert captured_paths == ["/ai/health"]
    assert resp.json() == {
        "status": "healthy",
        "configured": True,
        "reachable": True,
        "detail": "AI service is reachable.",
        "upstream_status_code": 200,
        "upstream_payload": {"status": "ok", "service": "teamski_ai"},
    }


def test_ai_health_unavailable_connection_and_upstream_error(
    ai_client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """GET /ai/health handles unreachable connections and non-2xx upstream responses."""
    headers = _register_and_login(ai_client)
    monkeypatch.setattr(settings, "AI_SERVICE_URL", "http://ai-service.local:8001")

    # Connection refused / unreachable -> 503 unavailable
    def connect_err_handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("Connection refused", request=request)

    _mock_ai_transport(monkeypatch, "http://ai-service.local:8001", connect_err_handler)
    unreachable = ai_client.get("/ai/health", headers=headers)
    assert unreachable.status_code == 503
    data = unreachable.json()
    assert data["status"] == "unavailable"
    assert data["configured"] is True
    assert data["reachable"] is False

    # Upstream 503 -> 502 unavailable with upstream_status_code
    _mock_ai_transport(
        monkeypatch,
        "http://ai-service.local:8001",
        lambda _req: httpx.Response(503, json={"detail": "Booting"}),
    )
    upstream_fail = ai_client.get("/ai/health", headers=headers)
    assert upstream_fail.status_code == 502
    fail_data = upstream_fail.json()
    assert fail_data["status"] == "unavailable"
    assert fail_data["configured"] is True
    assert fail_data["reachable"] is False
    assert fail_data["upstream_status_code"] == 503


def test_ai_health_timeout_and_invalid_json(
    ai_client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """GET /ai/health handles request timeouts (504) and invalid upstream JSON (502)."""
    headers = _register_and_login(ai_client)
    monkeypatch.setattr(settings, "AI_SERVICE_URL", "http://ai-service.local:8001")

    # Timeout -> 504
    def timeout_handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ReadTimeout("Timed out", request=request)

    _mock_ai_transport(monkeypatch, "http://ai-service.local:8001", timeout_handler)
    timed_out = ai_client.get("/ai/health", headers=headers)
    assert timed_out.status_code == 504
    assert timed_out.json()["status"] == "unavailable"
    assert timed_out.json()["configured"] is True
    assert timed_out.json()["reachable"] is False

    # Invalid JSON -> 502
    _mock_ai_transport(
        monkeypatch,
        "http://ai-service.local:8001",
        lambda _req: httpx.Response(200, content=b"<html>not json</html>"),
    )
    invalid_json = ai_client.get("/ai/health", headers=headers)
    assert invalid_json.status_code == 502
    assert invalid_json.json()["status"] == "unavailable"
    assert invalid_json.json()["configured"] is True
    assert invalid_json.json()["reachable"] is False
    assert "invalid json" in invalid_json.json()["detail"].lower()


@pytest.mark.anyio
async def test_request_ai_service_helper(monkeypatch: pytest.MonkeyPatch) -> None:
    """Reusable request_ai_service helper parses JSON and raises HTTPException on errors."""
    monkeypatch.setattr(settings, "AI_SERVICE_URL", "http://ai-service.local:8001")
    _mock_ai_transport(
        monkeypatch,
        "http://ai-service.local:8001",
        lambda _req: httpx.Response(200, json={"result": "ok"}),
    )
    payload = await request_ai_service("GET", "/status")
    assert payload == {"result": "ok"}

    _mock_ai_transport(
        monkeypatch,
        "http://ai-service.local:8001",
        lambda _req: httpx.Response(200, content=b"not-json"),
    )
    with pytest.raises(HTTPException) as exc_info:
        await request_ai_service("GET", "/status")
    assert exc_info.value.status_code == 502
