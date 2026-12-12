"""Tests for POST /projects/{project_id}/ai/chat integrating with Person 3's AI contract."""

from collections.abc import Generator
import json

import httpx
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.config import settings
from app.core.database import Base, get_db
from app.main import app
from app.models.team_member import TeamMember
from app.schemas.ai import AIUserRole
from app.services.ai_chat_service import map_team_role_to_ai_role


@pytest.fixture
def ai_chat_client(
    monkeypatch: pytest.MonkeyPatch,
) -> Generator[tuple[TestClient, sessionmaker[Session]], None, None]:
    """Provide a TestClient backed by an isolated in-memory SQLite database."""
    monkeypatch.setattr(settings, "SECRET_KEY", "test-only-ai-chat-secret-key-at-least-32-bytes")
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

    app.dependency_overrides[get_db] = _override_get_db
    with TestClient(app) as client:
        yield client, TestingSessionLocal

    app.dependency_overrides.clear()
    Base.metadata.drop_all(bind=engine)
    engine.dispose()


def _register_and_login(
    client: TestClient,
    username: str,
    email: str,
    password: str = "StrongPassword123",
) -> tuple[dict, dict[str, str]]:
    """Helper to register a user and return (user_json, auth_headers)."""
    reg = client.post(
        "/auth/register",
        json={"username": username, "email": email, "password": password},
    )
    assert reg.status_code == 201
    login = client.post(
        "/auth/login",
        json={"email": email, "password": password},
    )
    assert login.status_code == 200
    token = login.json()["access_token"]
    return reg.json(), {"Authorization": f"Bearer {token}"}


def _setup_team_and_project(
    client: TestClient,
    owner_headers: dict[str, str],
    member_email: str,
    project_name: str = "SyncMind",
    github_repo_url: str | None = "https://github.com/tapu-ke-papa/SyncMind",
) -> tuple[int, int]:
    """Create a team with a member and a project, returning (team_id, project_id)."""
    team_id = client.post(
        "/teams/",
        json={"name": f"Team for {project_name}"},
        headers=owner_headers,
    ).json()["id"]

    add_resp = client.post(
        f"/teams/{team_id}/members",
        json={"email": member_email},
        headers=owner_headers,
    )
    assert add_resp.status_code == 201

    project_id = client.post(
        "/projects/",
        json={
            "team_id": team_id,
            "name": project_name,
            "description": "AI collaboration workspace",
            "github_repo_url": github_repo_url,
        },
        headers=owner_headers,
    ).json()["id"]
    return team_id, project_id


def _mock_ai_transport(monkeypatch: pytest.MonkeyPatch, handler) -> None:
    """Patch ai_service.create_ai_http_client with an httpx.MockTransport."""
    transport = httpx.MockTransport(handler)
    monkeypatch.setattr(
        "app.services.ai_service.create_ai_http_client",
        lambda url=None: httpx.AsyncClient(
            base_url=url or "http://localhost:8001",
            transport=transport,
        ),
    )


def test_ai_chat_requires_authentication(
    ai_chat_client: tuple[TestClient, sessionmaker[Session]],
) -> None:
    """POST /projects/{id}/ai/chat must return 401 when unauthenticated."""
    client, _ = ai_chat_client
    resp = client.post("/projects/1/ai/chat", json={"question": "Which endpoints exist?"})
    assert resp.status_code == 401


def test_ai_chat_requires_team_membership_and_valid_project(
    ai_chat_client: tuple[TestClient, sessionmaker[Session]],
) -> None:
    """Non-members receive 403 and missing projects return 404."""
    client, _ = ai_chat_client
    _, owner_headers = _register_and_login(client, "owner", "owner@example.com")
    member, _ = _register_and_login(client, "member", "member@example.com")
    _, outsider_headers = _register_and_login(client, "outsider", "outsider@example.com")

    _, project_id = _setup_team_and_project(client, owner_headers, member["email"])

    assert (
        client.post(
            f"/projects/{project_id}/ai/chat",
            json={"question": "Can I access this?"},
            headers=outsider_headers,
        ).status_code
        == 403
    )

    assert (
        client.post(
            "/projects/99999/ai/chat",
            json={"question": "Missing project"},
            headers=owner_headers,
        ).status_code
        == 404
    )


def test_ai_chat_success_sends_exact_contract_and_scoped_context(
    ai_chat_client: tuple[TestClient, sessionmaker[Session]],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """POST /projects/{id}/ai/chat forwards scoped context to Person 3's /ai/chat and maps fields."""
    client, session_factory = ai_chat_client
    _, owner_headers = _register_and_login(client, "owner2", "owner2@example.com")
    maya, maya_headers = _register_and_login(client, "Maya", "maya@example.com")

    team_id, target_project_id = _setup_team_and_project(
        client, owner_headers, maya["email"], "SyncMind"
    )

    # Set Maya's team role to "frontend" to verify role mapping -> "Frontend"
    with session_factory() as db:
        membership = (
            db.query(TeamMember)
            .filter(TeamMember.team_id == team_id, TeamMember.user_id == maya["id"])
            .one()
        )
        membership.role = "frontend"
        db.commit()

    # Add discussion message and task to target project
    assert (
        client.post(
            f"/projects/{target_project_id}/messages",
            json={"content": "Let's finalize the /teams endpoints"},
            headers=maya_headers,
        ).status_code
        == 201
    )
    assert (
        client.post(
            f"/projects/{target_project_id}/tasks",
            json={"title": "Wire frontend login", "status": "in_progress", "assigned_to": maya["id"]},
            headers=maya_headers,
        ).status_code
        == 201
    )

    # Create an unrelated second project with its own message & task (must NOT leak!)
    unrelated_project_id = client.post(
        "/projects/",
        json={"team_id": team_id, "name": "Unrelated Secret Project"},
        headers=owner_headers,
    ).json()["id"]
    client.post(
        f"/projects/{unrelated_project_id}/messages",
        json={"content": "TOP SECRET UNRELATED DISCUSSION"},
        headers=owner_headers,
    )
    client.post(
        f"/projects/{unrelated_project_id}/tasks",
        json={"title": "TOP SECRET UNRELATED TASK"},
        headers=owner_headers,
    )

    captured_requests: list[tuple[str, dict]] = []

    def handler(request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content.decode("utf-8"))
        captured_requests.append((request.url.path, body))
        return httpx.Response(
            200,
            json={
                "answer": "Available backend endpoints include /auth, /teams, /projects, and /tasks.",
                "project_id": body["project_id"],
                "channel_id": body["channel_id"],
                "provider": "gemini",
                "citations": [{"source": "discussions", "id": 1}],
                "suggested_followups": ["Want sample request payloads?"],
            },
        )

    _mock_ai_transport(monkeypatch, handler)

    resp = client.post(
        f"/projects/{target_project_id}/ai/chat",
        json={"question": "  Which backend endpoints are available?  "},
        headers=maya_headers,
    )
    assert resp.status_code == 200
    assert resp.json() == {
        "answer": "Available backend endpoints include /auth, /teams, /projects, and /tasks.",
        "project_id": f"proj-{target_project_id}",
        "channel_id": "general",
        "provider": "gemini",
        "citations": [{"source": "discussions", "id": 1}],
        "suggested_followups": ["Want sample request payloads?"],
    }

    # Verify exact upstream request contract
    assert len(captured_requests) == 1
    path, sent = captured_requests[0]
    assert path == "/ai/chat"
    assert sent["project_id"] == f"proj-{target_project_id}"
    assert sent["channel_id"] == "general"
    assert sent["user_name"] == "Maya"
    assert sent["user_role"] == "Frontend"
    assert sent["question"] == "Which backend endpoints are available?"
    assert sent["save_to_memory"] is True

    ctx = sent["context"]
    assert ctx["project_id"] == f"proj-{target_project_id}"
    assert ctx["project_name"] == "SyncMind"
    assert ctx["description"] == "AI collaboration workspace"
    assert len(ctx["discussions"]) == 1
    discussion = ctx["discussions"][0]
    assert isinstance(discussion["id"], str)
    assert discussion["channel_id"] == "general"
    assert discussion["author"] == "Maya"
    assert discussion["role"] == "Frontend"
    assert discussion["content"] == "Let's finalize the /teams endpoints"
    assert discussion["is_ai"] is False
    assert isinstance(discussion["timestamp"], str)

    assert len(ctx["tasks"]) == 1
    task_item = ctx["tasks"][0]
    assert isinstance(task_item["id"], str)
    assert task_item["title"] == "Wire frontend login"
    assert task_item["description"] == ""
    assert task_item["status"] == "in_progress"
    assert task_item["priority"] == "medium"
    assert task_item["assignee"] == "Maya"
    assert task_item["role"] == "Frontend"

    assert ctx["github_activity"] == {
        "repo_name": "tapu-ke-papa/SyncMind",
        "commits": [],
        "pull_requests": [],
        "issues": [],
    }

    # Verify isolation and zero secret exposure
    serialized_sent = json.dumps(sent)
    assert "Unrelated Secret Project" not in serialized_sent
    assert "TOP SECRET UNRELATED" not in serialized_sent
    assert "hashed_password" not in serialized_sent
    assert settings.SECRET_KEY not in serialized_sent


def test_ai_chat_validation_errors(
    ai_chat_client: tuple[TestClient, sessionmaker[Session]],
) -> None:
    """Empty, whitespace, or oversized questions and blank channel_id must return 422."""
    client, _ = ai_chat_client
    _, owner_headers = _register_and_login(client, "owner3", "owner3@example.com")
    member, _ = _register_and_login(client, "member3", "member3@example.com")
    _, project_id = _setup_team_and_project(client, owner_headers, member["email"])

    assert (
        client.post(
            f"/projects/{project_id}/ai/chat",
            json={"question": ""},
            headers=owner_headers,
        ).status_code
        == 422
    )
    assert (
        client.post(
            f"/projects/{project_id}/ai/chat",
            json={"question": "   "},
            headers=owner_headers,
        ).status_code
        == 422
    )
    assert (
        client.post(
            f"/projects/{project_id}/ai/chat",
            json={"question": "x" * 4001},
            headers=owner_headers,
        ).status_code
        == 422
    )
    assert (
        client.post(
            f"/projects/{project_id}/ai/chat",
            json={"question": "Valid question", "channel_id": "   "},
            headers=owner_headers,
        ).status_code
        == 422
    )


def test_ai_chat_error_handling_offline_timeout_upstream_and_invalid_payload(
    ai_chat_client: tuple[TestClient, sessionmaker[Session]],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Backend handles AI service offline, timeout, upstream errors, and malformed responses cleanly."""
    client, _ = ai_chat_client
    _, owner_headers = _register_and_login(client, "owner4", "owner4@example.com")
    member, _ = _register_and_login(client, "member4", "member4@example.com")
    _, project_id = _setup_team_and_project(
        client, owner_headers, member["email"], github_repo_url=None
    )

    # 1. AI service offline / connection refused -> 503
    def offline_handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("Connection refused", request=request)

    _mock_ai_transport(monkeypatch, offline_handler)
    offline_resp = client.post(
        f"/projects/{project_id}/ai/chat",
        json={"question": "Hello?"},
        headers=owner_headers,
    )
    assert offline_resp.status_code == 503
    assert "unreachable" in offline_resp.json()["detail"].lower()

    # 2. Timeout -> 504
    def timeout_handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ReadTimeout("Timed out", request=request)

    _mock_ai_transport(monkeypatch, timeout_handler)
    timeout_resp = client.post(
        f"/projects/{project_id}/ai/chat",
        json={"question": "Hello?"},
        headers=owner_headers,
    )
    assert timeout_resp.status_code == 504
    assert "timed out" in timeout_resp.json()["detail"].lower()

    # 3. Upstream HTTP 500 -> 502
    _mock_ai_transport(
        monkeypatch,
        lambda _req: httpx.Response(500, json={"detail": "Gemini failure"}),
    )
    upstream_resp = client.post(
        f"/projects/{project_id}/ai/chat",
        json={"question": "Hello?"},
        headers=owner_headers,
    )
    assert upstream_resp.status_code == 502

    # 4. Invalid JSON -> 502
    _mock_ai_transport(
        monkeypatch,
        lambda _req: httpx.Response(200, content=b"not-json"),
    )
    bad_json_resp = client.post(
        f"/projects/{project_id}/ai/chat",
        json={"question": "Hello?"},
        headers=owner_headers,
    )
    assert bad_json_resp.status_code == 502

    # 5. JSON missing required fields (`answer`, etc.) -> 502
    _mock_ai_transport(
        monkeypatch,
        lambda _req: httpx.Response(200, json={"unexpected": "shape"}),
    )
    bad_shape_resp = client.post(
        f"/projects/{project_id}/ai/chat",
        json={"question": "Hello?"},
        headers=owner_headers,
    )
    assert bad_shape_resp.status_code == 502
    assert "unexpected response format" in bad_shape_resp.json()["detail"].lower()


def test_role_mapping_to_person3_enum_values() -> None:
    """TeamMember.role strings map accurately to Person 3's AIUserRole enum values."""
    assert map_team_role_to_ai_role("frontend") == AIUserRole.FRONTEND
    assert map_team_role_to_ai_role("Backend") == AIUserRole.BACKEND
    assert map_team_role_to_ai_role("ai/ml") == AIUserRole.AI_ML
    assert map_team_role_to_ai_role("database") == AIUserRole.DATABASE
    assert map_team_role_to_ai_role("Integration/Testing") == AIUserRole.INTEGRATION_TESTING
    assert map_team_role_to_ai_role("owner") == AIUserRole.GENERAL
    assert map_team_role_to_ai_role("member") == AIUserRole.GENERAL
    assert map_team_role_to_ai_role("unrecognized") == AIUserRole.GENERAL
