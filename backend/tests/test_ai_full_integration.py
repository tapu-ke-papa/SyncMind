"""End-to-end integration tests connecting SyncMind Backend directly to Person 3's AI FastAPI app."""

from collections.abc import Generator
from pathlib import Path
import sys

import httpx
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

# Make sibling `ai/` package importable for real in-process ASGI transport testing
_AI_DIR = Path(__file__).resolve().parents[2] / "ai"
if str(_AI_DIR) not in sys.path:
    sys.path.insert(0, str(_AI_DIR))

from teamski_ai.agent import TeamskiAgent  # noqa: E402
from teamski_ai.api.main import app as ai_app  # noqa: E402
from teamski_ai.api.router import get_agent as get_ai_agent  # noqa: E402
from teamski_ai.llm.mock import MockLLMProvider  # noqa: E402

from app.core.config import settings  # noqa: E402
from app.core.database import Base, get_db  # noqa: E402
from app.main import app  # noqa: E402


@pytest.fixture
def integrated_client(
    monkeypatch: pytest.MonkeyPatch,
) -> Generator[TestClient, None, None]:
    """Wire Backend TestClient directly to Person 3's real AI FastAPI app via ASGITransport."""
    monkeypatch.setattr(settings, "SECRET_KEY", "test-only-integration-secret-key-at-least-32-bytes")
    monkeypatch.setattr(settings, "JWT_ALGORITHM", "HS256")
    monkeypatch.setattr(settings, "ACCESS_TOKEN_EXPIRE_MINUTES", 30)
    monkeypatch.setattr(settings, "AI_SERVICE_URL", "http://localhost:8001")
    monkeypatch.setattr(settings, "AI_SERVICE_TIMEOUT_SECONDS", 10.0)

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

    shared_ai_agent = TeamskiAgent(llm_provider=MockLLMProvider())
    ai_app.dependency_overrides[get_ai_agent] = lambda: shared_ai_agent

    ai_transport = httpx.ASGITransport(app=ai_app)
    monkeypatch.setattr(
        "app.services.ai_service.create_ai_http_client",
        lambda url=None: httpx.AsyncClient(
            base_url=url or "http://localhost:8001",
            transport=ai_transport,
        ),
    )

    app.dependency_overrides[get_db] = _override_get_db
    with TestClient(app) as client:
        yield client

    ai_app.dependency_overrides.clear()
    app.dependency_overrides.clear()
    Base.metadata.drop_all(bind=engine)
    engine.dispose()


def test_full_backend_to_ai_integration(
    integrated_client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Verify every Backend AI endpoint communicates end-to-end with Person 3's AI app."""
    # Register & login user
    reg = integrated_client.post(
        "/auth/register",
        json={
            "username": "maya",
            "email": "maya@example.com",
            "password": "StrongPassword123",
        },
    )
    assert reg.status_code == 201
    token = integrated_client.post(
        "/auth/login",
        json={"email": "maya@example.com", "password": "StrongPassword123"},
    ).json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # 1. Health check across Backend -> AI
    health = integrated_client.get("/ai/health", headers=headers)
    assert health.status_code == 200
    assert health.json()["status"] == "healthy"
    assert health.json()["reachable"] is True
    assert health.json()["upstream_payload"]["status"] == "ok"

    # Create team + project + discussion + task
    team_id = integrated_client.post(
        "/teams/",
        json={"name": "SyncMind Team"},
        headers=headers,
    ).json()["id"]
    project_id = integrated_client.post(
        "/projects/",
        json={
            "team_id": team_id,
            "name": "SyncMind",
            "description": "AI collaboration workspace for hackathon teams",
            "github_repo_url": "https://github.com/tapu-ke-papa/SyncMind",
        },
        headers=headers,
    ).json()["id"]

    assert (
        integrated_client.post(
            f"/projects/{project_id}/messages",
            json={"content": "Backend exposed /projects/{id}/ai/chat and /tasks endpoints."},
            headers=headers,
        ).status_code
        == 201
    )
    assert (
        integrated_client.post(
            f"/projects/{project_id}/tasks",
            json={"title": "Wire React dashboard", "status": "in_progress", "priority": "high"},
            headers=headers,
        ).status_code
        == 201
    )

    # Mock external GitHub REST API for deterministic offline testing
    def github_handler(request: httpx.Request) -> httpx.Response:
        if request.url.path.endswith("/commits"):
            return httpx.Response(
                200,
                json=[
                    {
                        "sha": "abc123456789",
                        "commit": {
                            "message": "feat(ai): integrate backend and ai routes",
                            "author": {"name": "srishsrujan", "date": "2026-12-12T10:00:00Z"},
                        },
                    }
                ],
            )
        if request.url.path.endswith("/pulls"):
            return httpx.Response(
                200,
                json=[
                    {
                        "number": 5,
                        "title": "Add AI endpoints",
                        "state": "open",
                        "body": "Wires backend to Person 3 AI service.",
                        "user": {"login": "tapu-ke-papa"},
                    }
                ],
            )
        if request.url.path.endswith("/issues"):
            return httpx.Response(
                200,
                json=[
                    {
                        "number": 9,
                        "title": "Add frontend integration",
                        "state": "open",
                        "labels": [{"name": "frontend"}],
                        "body": "Connect React UI to backend AI endpoints.",
                    }
                ],
            )
        return httpx.Response(404)

    gh_transport = httpx.MockTransport(github_handler)
    monkeypatch.setattr(
        "app.services.github_service._create_async_client",
        lambda: httpx.AsyncClient(
            base_url="https://api.github.com",
            transport=gh_transport,
        ),
    )

    # 2. GitHub activity route
    gh_activity = integrated_client.get(
        f"/projects/{project_id}/github/activity",
        headers=headers,
    )
    assert gh_activity.status_code == 200
    assert gh_activity.json()["repo_name"] == "tapu-ke-papa/SyncMind"
    assert len(gh_activity.json()["commits"]) == 1
    assert len(gh_activity.json()["pull_requests"]) == 1
    assert len(gh_activity.json()["issues"]) == 1

    # 3. Sync context Backend -> AI
    sync_resp = integrated_client.post(
        f"/projects/{project_id}/ai/context",
        json={"channel_id": "general", "include_github_activity": True},
        headers=headers,
    )
    assert sync_resp.status_code == 200
    assert sync_resp.json()["synced"] is True

    # 4. Shared AI chat Backend -> AI
    chat_resp = integrated_client.post(
        f"/projects/{project_id}/ai/chat",
        json={"question": "Which endpoints are exposed by backend?"},
        headers=headers,
    )
    assert chat_resp.status_code == 200
    assert chat_resp.json()["provider"] == "mock"
    assert len(chat_resp.json()["citations"]) > 0

    # 5. Summarize discussions Backend -> AI
    summarize_resp = integrated_client.post(
        f"/projects/{project_id}/ai/summarize",
        json={"channel_id": "general"},
        headers=headers,
    )
    assert summarize_resp.status_code == 200
    assert summarize_resp.json()["summary"]

    # 6. Generate tasks with auto_create=True (persists into Backend DB!)
    tasks_resp = integrated_client.post(
        f"/projects/{project_id}/ai/tasks/generate",
        json={"max_tasks": 2, "auto_create": True},
        headers=headers,
    )
    assert tasks_resp.status_code == 200
    tasks_data = tasks_resp.json()
    assert len(tasks_data["tasks"]) > 0
    assert len(tasks_data["created_task_ids"]) == len(tasks_data["tasks"])

    db_tasks = integrated_client.get(f"/projects/{project_id}/tasks", headers=headers)
    assert db_tasks.status_code == 200
    assert len(db_tasks.json()) == 1 + len(tasks_data["created_task_ids"])

    # 7. Progress analysis Backend -> AI
    progress_resp = integrated_client.post(
        f"/projects/{project_id}/ai/progress",
        headers=headers,
    )
    assert progress_resp.status_code == 200
    assert 0.0 <= progress_resp.json()["completion_percentage"] <= 100.0

    # 8. GitHub code change explanation Backend -> AI
    explain_resp = integrated_client.post(
        f"/projects/{project_id}/ai/github/explain",
        json={"raw_diff": "+ @router.post('/ai/chat')", "include_github_activity": True},
        headers=headers,
    )
    assert explain_resp.status_code == 200
    assert explain_resp.json()["summary"]
    assert "Frontend" in explain_resp.json()["impact_by_role"]

    # 9. Missing components detection Backend -> AI
    gaps_resp = integrated_client.post(
        f"/projects/{project_id}/ai/gaps",
        headers=headers,
    )
    assert gaps_resp.status_code == 200
    assert len(gaps_resp.json()["missing_components"]) > 0

    # 10. Validation & missing-repo edge cases
    bad_tasks = integrated_client.post(
        f"/projects/{project_id}/ai/tasks/generate",
        json={"max_tasks": 0},
        headers=headers,
    )
    assert bad_tasks.status_code == 422

    no_repo_proj_id = integrated_client.post(
        "/projects/",
        json={"team_id": team_id, "name": "No Repo Project"},
        headers=headers,
    ).json()["id"]
    no_repo_gh = integrated_client.get(
        f"/projects/{no_repo_proj_id}/github/activity",
        headers=headers,
    )
    assert no_repo_gh.status_code == 400
