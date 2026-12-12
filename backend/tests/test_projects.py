"""Tests for Project management APIs and team-based permissions."""

from collections.abc import Generator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.config import settings
from app.core.database import Base, get_db
from app.main import app


@pytest.fixture
def projects_client(
    monkeypatch: pytest.MonkeyPatch,
) -> Generator[TestClient, None, None]:
    """Provide a TestClient backed by an isolated in-memory SQLite database."""
    monkeypatch.setattr(settings, "SECRET_KEY", "test-only-projects-secret-key-at-least-32-bytes")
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


def _create_team_with_member(
    client: TestClient,
    owner_headers: dict[str, str],
    member_email: str,
    team_name: str = "Alpha Team",
) -> int:
    """Create a team as owner and add a member, returning team_id."""
    team_resp = client.post(
        "/teams/",
        json={"name": team_name, "description": f"{team_name} description"},
        headers=owner_headers,
    )
    assert team_resp.status_code == 201
    team_id = team_resp.json()["id"]

    add_resp = client.post(
        f"/teams/{team_id}/members",
        json={"email": member_email},
        headers=owner_headers,
    )
    assert add_resp.status_code == 201
    return team_id


def test_project_endpoints_require_authentication(projects_client: TestClient) -> None:
    """All /projects endpoints must return HTTP 401 when unauthenticated."""
    assert projects_client.post("/projects/", json={"team_id": 1, "name": "Demo"}).status_code == 401
    assert projects_client.get("/projects/").status_code == 401
    assert projects_client.get("/projects/1").status_code == 401
    assert projects_client.put("/projects/1", json={"name": "Updated"}).status_code == 401
    assert projects_client.delete("/projects/1").status_code == 401


def test_create_project_permissions_and_validation(projects_client: TestClient) -> None:
    """Any team member can create a project; outsiders get 403; invalid inputs get 422."""
    _, owner_headers = _register_and_login(projects_client, "owner", "owner@example.com")
    member, member_headers = _register_and_login(projects_client, "member", "member@example.com")
    _, outsider_headers = _register_and_login(projects_client, "outsider", "outsider@example.com")

    team_id = _create_team_with_member(projects_client, owner_headers, member["email"])

    # Member creates a project with valid GitHub URL
    created = projects_client.post(
        "/projects/",
        json={
            "team_id": team_id,
            "name": "SyncMind Core",
            "description": "AI hackathon assistant",
            "github_repo_url": "https://github.com/syncmind/core",
        },
        headers=member_headers,
    )
    assert created.status_code == 201
    data = created.json()
    assert data["team_id"] == team_id
    assert data["name"] == "SyncMind Core"
    assert data["github_repo_url"] == "https://github.com/syncmind/core"

    # Non-member cannot create a project in that team -> 403
    outsider_resp = projects_client.post(
        "/projects/",
        json={"team_id": team_id, "name": "Unauthorized Project"},
        headers=outsider_headers,
    )
    assert outsider_resp.status_code == 403

    # Non-existent team -> 404
    missing_team = projects_client.post(
        "/projects/",
        json={"team_id": 99999, "name": "Ghost Team Project"},
        headers=owner_headers,
    )
    assert missing_team.status_code == 404

    # Invalid GitHub URL -> 422
    bad_url = projects_client.post(
        "/projects/",
        json={
            "team_id": team_id,
            "name": "Bad URL",
            "github_repo_url": "https://gitlab.com/org/repo",
        },
        headers=owner_headers,
    )
    assert bad_url.status_code == 422

    # Missing repo name in GitHub URL -> 422
    incomplete_url = projects_client.post(
        "/projects/",
        json={
            "team_id": team_id,
            "name": "Incomplete URL",
            "github_repo_url": "https://github.com/onlyowner",
        },
        headers=owner_headers,
    )
    assert incomplete_url.status_code == 422

    dot_git_only_url = projects_client.post(
        "/projects/",
        json={
            "team_id": team_id,
            "name": "Dot Git Only",
            "github_repo_url": "https://github.com/onlyowner/.git",
        },
        headers=owner_headers,
    )
    assert dot_git_only_url.status_code == 422


def test_list_projects_and_team_filtering(projects_client: TestClient) -> None:
    """GET /projects/ returns only accessible projects and validates team_id filter."""
    _, alice_headers = _register_and_login(projects_client, "alice", "alice@example.com")
    bob, bob_headers = _register_and_login(projects_client, "bob", "bob@example.com")
    _, charlie_headers = _register_and_login(projects_client, "charlie", "charlie@example.com")

    shared_team_id = _create_team_with_member(projects_client, alice_headers, bob["email"], "Shared")
    private_team_id = projects_client.post(
        "/teams/",
        json={"name": "Alice Only"},
        headers=alice_headers,
    ).json()["id"]

    p_shared = projects_client.post(
        "/projects/",
        json={"team_id": shared_team_id, "name": "Shared Project"},
        headers=alice_headers,
    ).json()
    p_private = projects_client.post(
        "/projects/",
        json={"team_id": private_team_id, "name": "Private Project"},
        headers=alice_headers,
    ).json()

    # Alice sees both projects
    alice_projects = projects_client.get("/projects/", headers=alice_headers).json()
    assert {p["id"] for p in alice_projects} == {p_shared["id"], p_private["id"]}

    # Alice filters by private_team_id
    filtered = projects_client.get(
        f"/projects/?team_id={private_team_id}",
        headers=alice_headers,
    ).json()
    assert [p["id"] for p in filtered] == [p_private["id"]]

    # Bob sees only Shared Project
    bob_projects = projects_client.get("/projects/", headers=bob_headers).json()
    assert [p["id"] for p in bob_projects] == [p_shared["id"]]

    # Bob cannot filter by Alice's private team -> 403
    assert (
        projects_client.get(
            f"/projects/?team_id={private_team_id}",
            headers=bob_headers,
        ).status_code
        == 403
    )

    # Charlie sees no projects
    assert projects_client.get("/projects/", headers=charlie_headers).json() == []

    # Invalid team_id filter -> 404
    assert projects_client.get("/projects/?team_id=99999", headers=alice_headers).status_code == 404


def test_get_project_detail_and_access_control(projects_client: TestClient) -> None:
    """GET /projects/{id} returns project and team metadata only to team members."""
    _, owner_headers = _register_and_login(projects_client, "owner2", "owner2@example.com")
    member, member_headers = _register_and_login(projects_client, "member2", "member2@example.com")
    _, outsider_headers = _register_and_login(projects_client, "outsider2", "outsider2@example.com")

    team_id = _create_team_with_member(
        projects_client, owner_headers, member["email"], "Team Detail"
    )
    project_id = projects_client.post(
        "/projects/",
        json={
            "team_id": team_id,
            "name": "Detail App",
            "description": "Hackathon portal",
        },
        headers=owner_headers,
    ).json()["id"]

    # Team member accesses project detail
    detail_resp = projects_client.get(f"/projects/{project_id}", headers=member_headers)
    assert detail_resp.status_code == 200
    detail = detail_resp.json()
    assert detail["id"] == project_id
    assert detail["name"] == "Detail App"
    assert detail["team"]["id"] == team_id
    assert detail["team"]["name"] == "Team Detail"

    # Non-member gets 403
    assert projects_client.get(f"/projects/{project_id}", headers=outsider_headers).status_code == 403

    # Non-existent project gets 404
    assert projects_client.get("/projects/99999", headers=owner_headers).status_code == 404


def test_update_and_delete_project_owner_only(projects_client: TestClient) -> None:
    """Only team owners can update or delete a project."""
    _, owner_headers = _register_and_login(projects_client, "owner3", "owner3@example.com")
    member, member_headers = _register_and_login(projects_client, "member3", "member3@example.com")
    _, outsider_headers = _register_and_login(projects_client, "outsider3", "outsider3@example.com")

    team_id = _create_team_with_member(
        projects_client, owner_headers, member["email"], "Owner Ops Team"
    )
    project_id = projects_client.post(
        "/projects/",
        json={
            "team_id": team_id,
            "name": "Initial Name",
            "description": "Initial description",
        },
        headers=member_headers,
    ).json()["id"]

    # Regular member cannot update -> 403
    assert (
        projects_client.put(
            f"/projects/{project_id}",
            json={"name": "Member Edit"},
            headers=member_headers,
        ).status_code
        == 403
    )

    # Outsider cannot update -> 403
    assert (
        projects_client.put(
            f"/projects/{project_id}",
            json={"name": "Outsider Edit"},
            headers=outsider_headers,
        ).status_code
        == 403
    )

    # Owner updates project successfully
    updated = projects_client.put(
        f"/projects/{project_id}",
        json={
            "name": "Updated Name",
            "description": "Updated description",
            "github_repo_url": "https://github.com/syncmind/backend",
        },
        headers=owner_headers,
    )
    assert updated.status_code == 200
    assert updated.json()["name"] == "Updated Name"
    assert updated.json()["description"] == "Updated description"
    assert updated.json()["github_repo_url"] == "https://github.com/syncmind/backend"

    # Invalid update values -> 422
    assert (
        projects_client.put(
            f"/projects/{project_id}",
            json={"name": None},
            headers=owner_headers,
        ).status_code
        == 422
    )
    assert (
        projects_client.put(
            f"/projects/{project_id}",
            json={"github_repo_url": "not-a-url"},
            headers=owner_headers,
        ).status_code
        == 422
    )

    # Update missing project -> 404
    assert (
        projects_client.put(
            "/projects/99999",
            json={"name": "Missing"},
            headers=owner_headers,
        ).status_code
        == 404
    )

    # Regular member cannot delete -> 403
    assert (
        projects_client.delete(
            f"/projects/{project_id}",
            headers=member_headers,
        ).status_code
        == 403
    )

    # Outsider cannot delete -> 403
    assert (
        projects_client.delete(
            f"/projects/{project_id}",
            headers=outsider_headers,
        ).status_code
        == 403
    )

    # Delete missing project -> 404
    assert (
        projects_client.delete(
            "/projects/99999",
            headers=owner_headers,
        ).status_code
        == 404
    )

    # Owner deletes project -> 204
    delete_resp = projects_client.delete(
        f"/projects/{project_id}",
        headers=owner_headers,
    )
    assert delete_resp.status_code == 204

    # Subsequent GET returns 404
    assert (
        projects_client.get(
            f"/projects/{project_id}",
            headers=owner_headers,
        ).status_code
        == 404
    )
