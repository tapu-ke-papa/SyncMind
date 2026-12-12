"""Tests for public GitHub repository integration using mocked HTTP responses."""

from collections.abc import Generator

import httpx
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.config import settings
from app.core.database import Base, get_db
from app.main import app


@pytest.fixture
def github_client(
    monkeypatch: pytest.MonkeyPatch,
) -> Generator[TestClient, None, None]:
    """Provide a TestClient backed by an isolated in-memory SQLite database."""
    monkeypatch.setattr(settings, "SECRET_KEY", "test-only-github-secret-key-at-least-32-bytes")
    monkeypatch.setattr(settings, "JWT_ALGORITHM", "HS256")
    monkeypatch.setattr(settings, "ACCESS_TOKEN_EXPIRE_MINUTES", 30)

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


def _create_project(
    client: TestClient,
    owner_headers: dict[str, str],
    member_email: str,
    github_repo_url: str | None,
) -> int:
    """Create a team with a member and a project, returning project_id."""
    team_id = client.post(
        "/teams/",
        json={"name": "GitHub Team"},
        headers=owner_headers,
    ).json()["id"]

    add_resp = client.post(
        f"/teams/{team_id}/members",
        json={"email": member_email},
        headers=owner_headers,
    )
    assert add_resp.status_code == 201

    project_resp = client.post(
        "/projects/",
        json={
            "team_id": team_id,
            "name": "Linked Repo Project",
            "github_repo_url": github_repo_url,
        },
        headers=owner_headers,
    )
    assert project_resp.status_code == 201
    return project_resp.json()["id"]


def _mock_github_transport(monkeypatch: pytest.MonkeyPatch, handler) -> None:
    """Patch github_service._create_async_client with an httpx.MockTransport."""
    transport = httpx.MockTransport(handler)
    monkeypatch.setattr(
        "app.services.github_service._create_async_client",
        lambda: httpx.AsyncClient(
            base_url="https://api.github.com",
            transport=transport,
        ),
    )


def test_github_endpoint_requires_auth_and_team_membership(github_client: TestClient) -> None:
    """Endpoint must enforce authentication (401), project lookup (404), and team membership (403)."""
    assert github_client.get("/projects/1/github").status_code == 401

    _, owner_headers = _register_and_login(github_client, "owner", "owner@example.com")
    member, member_headers = _register_and_login(github_client, "member", "member@example.com")
    _, outsider_headers = _register_and_login(github_client, "outsider", "outsider@example.com")

    project_id = _create_project(github_client, owner_headers, member["email"], None)

    # Missing project -> 404
    assert github_client.get("/projects/99999/github", headers=owner_headers).status_code == 404

    # Non-member -> 403
    assert github_client.get(f"/projects/{project_id}/github", headers=outsider_headers).status_code == 403

    # Team member with no linked repo URL -> 400 with clear error message
    no_repo = github_client.get(f"/projects/{project_id}/github", headers=member_headers)
    assert no_repo.status_code == 400
    assert "no github repository url" in no_repo.json()["detail"].lower()


def test_github_fetch_public_repository_success(
    github_client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Team members can fetch formatted public GitHub repository metadata."""
    _, owner_headers = _register_and_login(github_client, "owner2", "owner2@example.com")
    member, member_headers = _register_and_login(github_client, "member2", "member2@example.com")

    project_id = _create_project(
        github_client,
        owner_headers,
        member["email"],
        "https://github.com/fastapi/fastapi.git/",
    )

    captured_paths: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        captured_paths.append(request.url.path)
        return httpx.Response(
            200,
            json={
                "name": "fastapi",
                "full_name": "fastapi/fastapi",
                "description": "FastAPI framework, high performance, easy to learn",
                "html_url": "https://github.com/fastapi/fastapi",
                "default_branch": "master",
                "visibility": "public",
                "stargazers_count": 82000,
                "open_issues_count": 42,
                "updated_at": "2026-12-12T10:00:00Z",
            },
        )

    _mock_github_transport(monkeypatch, handler)

    resp = github_client.get(f"/projects/{project_id}/github", headers=member_headers)
    assert resp.status_code == 200
    assert captured_paths == ["/repos/fastapi/fastapi"]

    data = resp.json()
    assert data == {
        "name": "fastapi",
        "full_name": "fastapi/fastapi",
        "description": "FastAPI framework, high performance, easy to learn",
        "html_url": "https://github.com/fastapi/fastapi",
        "default_branch": "master",
        "visibility": "public",
        "stars_count": 82000,
        "open_issues_count": 42,
        "updated_at": "2026-12-12T10:00:00Z",
    }


def test_github_handles_404_rate_limit_timeout_and_upstream_errors(
    github_client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """GitHub 404, rate limit, timeout, and network errors should return clean HTTP errors."""
    _, owner_headers = _register_and_login(github_client, "owner3", "owner3@example.com")
    member, _ = _register_and_login(github_client, "member3", "member3@example.com")
    project_id = _create_project(
        github_client,
        owner_headers,
        member["email"],
        "https://github.com/syncmind/nonexistent",
    )

    # 1. GitHub 404 (not found or private) -> 404
    _mock_github_transport(
        monkeypatch,
        lambda _req: httpx.Response(404, json={"message": "Not Found"}),
    )
    not_found = github_client.get(f"/projects/{project_id}/github", headers=owner_headers)
    assert not_found.status_code == 404
    assert "not found" in not_found.json()["detail"].lower()

    # 2. GitHub 403 rate limit -> 429
    _mock_github_transport(
        monkeypatch,
        lambda _req: httpx.Response(
            403,
            headers={"X-RateLimit-Remaining": "0"},
            json={"message": "API rate limit exceeded"},
        ),
    )
    rate_limited = github_client.get(f"/projects/{project_id}/github", headers=owner_headers)
    assert rate_limited.status_code == 429
    assert "rate limit" in rate_limited.json()["detail"].lower()

    # 3. Timeout -> 504
    def timeout_handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ReadTimeout("Timed out", request=request)

    _mock_github_transport(monkeypatch, timeout_handler)
    timed_out = github_client.get(f"/projects/{project_id}/github", headers=owner_headers)
    assert timed_out.status_code == 504
    assert "timed out" in timed_out.json()["detail"].lower()

    # 4. Network error -> 502
    def network_error_handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("Connection failed", request=request)

    _mock_github_transport(monkeypatch, network_error_handler)
    connect_err = github_client.get(f"/projects/{project_id}/github", headers=owner_headers)
    assert connect_err.status_code == 502

    # 5. Upstream 500 -> 502
    _mock_github_transport(
        monkeypatch,
        lambda _req: httpx.Response(500, json={"message": "Internal Server Error"}),
    )
    upstream_err = github_client.get(f"/projects/{project_id}/github", headers=owner_headers)
    assert upstream_err.status_code == 502
