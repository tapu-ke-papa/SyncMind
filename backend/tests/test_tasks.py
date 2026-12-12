"""Tests for Task management APIs, filters, assignee validation, and permissions."""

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
def tasks_client(
    monkeypatch: pytest.MonkeyPatch,
) -> Generator[TestClient, None, None]:
    """Provide a TestClient backed by an isolated in-memory SQLite database."""
    monkeypatch.setattr(settings, "SECRET_KEY", "test-only-tasks-secret-key-at-least-32-bytes")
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


def _setup_team_and_project(
    client: TestClient,
    owner_headers: dict[str, str],
    member_emails: list[str],
    project_name: str = "SyncMind Tasks",
) -> tuple[int, int]:
    """Create a team, add members, create a project, and return (team_id, project_id)."""
    team_id = client.post(
        "/teams/",
        json={"name": f"Team for {project_name}"},
        headers=owner_headers,
    ).json()["id"]

    for email in member_emails:
        resp = client.post(
            f"/teams/{team_id}/members",
            json={"email": email},
            headers=owner_headers,
        )
        assert resp.status_code == 201

    project_id = client.post(
        "/projects/",
        json={"team_id": team_id, "name": project_name},
        headers=owner_headers,
    ).json()["id"]
    return team_id, project_id


def test_task_endpoints_require_authentication(tasks_client: TestClient) -> None:
    """All task endpoints must return HTTP 401 when unauthenticated."""
    assert tasks_client.post("/projects/1/tasks", json={"title": "Demo"}).status_code == 401
    assert tasks_client.get("/projects/1/tasks").status_code == 401
    assert tasks_client.get("/projects/1/tasks/1").status_code == 401
    assert tasks_client.put("/projects/1/tasks/1", json={"title": "Edit"}).status_code == 401
    assert tasks_client.delete("/projects/1/tasks/1").status_code == 401


def test_create_task_validation_and_assignee_checks(tasks_client: TestClient) -> None:
    """Members can create tasks; assignees must be in the team; invalid inputs return 422."""
    _, owner_headers = _register_and_login(tasks_client, "owner", "owner@example.com")
    alice, alice_headers = _register_and_login(tasks_client, "alice", "alice@example.com")
    outsider, outsider_headers = _register_and_login(tasks_client, "outsider", "outsider@example.com")

    _, project_id = _setup_team_and_project(tasks_client, owner_headers, [alice["email"]])

    # Member creates a task assigned to themselves
    resp = tasks_client.post(
        f"/projects/{project_id}/tasks",
        json={
            "title": "Implement OAuth",
            "description": "Add login endpoint",
            "assigned_to": alice["id"],
            "status": "in_progress",
            "priority": "high",
            "due_date": "2026-12-20T18:00:00Z",
        },
        headers=alice_headers,
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["project_id"] == project_id
    assert data["created_by"] == alice["id"]
    assert data["assigned_to"] == alice["id"]
    assert data["status"] == "in_progress"
    assert data["priority"] == "high"
    assert data["assignee"]["username"] == "alice"
    assert "hashed_password" not in data["assignee"]

    # Non-member cannot create tasks -> 403
    assert (
        tasks_client.post(
            f"/projects/{project_id}/tasks",
            json={"title": "Unauthorized"},
            headers=outsider_headers,
        ).status_code
        == 403
    )

    # Missing project -> 404
    assert (
        tasks_client.post(
            "/projects/99999/tasks",
            json={"title": "No project"},
            headers=owner_headers,
        ).status_code
        == 404
    )

    # Assigning to a user NOT in the team -> 400
    bad_assignee = tasks_client.post(
        f"/projects/{project_id}/tasks",
        json={"title": "Bad assignee", "assigned_to": outsider["id"]},
        headers=owner_headers,
    )
    assert bad_assignee.status_code == 400

    # Assigning to a non-existent user -> 404
    missing_assignee = tasks_client.post(
        f"/projects/{project_id}/tasks",
        json={"title": "Ghost assignee", "assigned_to": 99999},
        headers=owner_headers,
    )
    assert missing_assignee.status_code == 404

    # Validation errors -> 422 (blank title, oversized title, invalid status/priority)
    assert (
        tasks_client.post(
            f"/projects/{project_id}/tasks",
            json={"title": "   "},
            headers=owner_headers,
        ).status_code
        == 422
    )
    assert (
        tasks_client.post(
            f"/projects/{project_id}/tasks",
            json={"title": "x" * 201},
            headers=owner_headers,
        ).status_code
        == 422
    )
    assert (
        tasks_client.post(
            f"/projects/{project_id}/tasks",
            json={"title": "Bad status", "status": "archived"},
            headers=owner_headers,
        ).status_code
        == 422
    )
    assert (
        tasks_client.post(
            f"/projects/{project_id}/tasks",
            json={"title": "Bad priority", "priority": "critical"},
            headers=owner_headers,
        ).status_code
        == 422
    )


def test_list_tasks_with_status_and_assignee_filters(tasks_client: TestClient) -> None:
    """GET /projects/{id}/tasks supports optional status and assigned_to filters."""
    owner, owner_headers = _register_and_login(tasks_client, "owner2", "owner2@example.com")
    alice, alice_headers = _register_and_login(tasks_client, "alice2", "alice2@example.com")
    _, outsider_headers = _register_and_login(tasks_client, "outsider2", "outsider2@example.com")

    _, project_id = _setup_team_and_project(tasks_client, owner_headers, [alice["email"]])

    tasks_client.post(
        f"/projects/{project_id}/tasks",
        json={"title": "T1", "status": "todo", "assigned_to": alice["id"]},
        headers=owner_headers,
    )
    tasks_client.post(
        f"/projects/{project_id}/tasks",
        json={"title": "T2", "status": "in_progress", "assigned_to": alice["id"]},
        headers=owner_headers,
    )
    tasks_client.post(
        f"/projects/{project_id}/tasks",
        json={"title": "T3", "status": "done", "assigned_to": owner["id"]},
        headers=alice_headers,
    )

    all_tasks = tasks_client.get(f"/projects/{project_id}/tasks", headers=alice_headers)
    assert all_tasks.status_code == 200
    assert {t["title"] for t in all_tasks.json()} == {"T1", "T2", "T3"}

    by_status = tasks_client.get(
        f"/projects/{project_id}/tasks?status=in_progress",
        headers=alice_headers,
    )
    assert by_status.status_code == 200
    assert [t["title"] for t in by_status.json()] == ["T2"]

    by_assignee = tasks_client.get(
        f"/projects/{project_id}/tasks?assigned_to={alice['id']}",
        headers=owner_headers,
    )
    assert by_assignee.status_code == 200
    assert {t["title"] for t in by_assignee.json()} == {"T1", "T2"}

    combined = tasks_client.get(
        f"/projects/{project_id}/tasks?status=todo&assigned_to={alice['id']}",
        headers=owner_headers,
    )
    assert combined.status_code == 200
    assert [t["title"] for t in combined.json()] == ["T1"]

    # Non-member rejected -> 403
    assert (
        tasks_client.get(f"/projects/{project_id}/tasks", headers=outsider_headers).status_code
        == 403
    )


def test_get_task_detail_and_cross_project_404(tasks_client: TestClient) -> None:
    """GET task detail enforces team membership and project scoping."""
    _, owner_headers = _register_and_login(tasks_client, "owner3", "owner3@example.com")
    alice, alice_headers = _register_and_login(tasks_client, "alice3", "alice3@example.com")
    _, outsider_headers = _register_and_login(tasks_client, "outsider3", "outsider3@example.com")

    team_id, project_one_id = _setup_team_and_project(
        tasks_client, owner_headers, [alice["email"]], "Project A"
    )
    project_two_id = tasks_client.post(
        "/projects/",
        json={"team_id": team_id, "name": "Project B"},
        headers=owner_headers,
    ).json()["id"]

    task = tasks_client.post(
        f"/projects/{project_one_id}/tasks",
        json={"title": "Scoped Task"},
        headers=alice_headers,
    ).json()

    detail = tasks_client.get(
        f"/projects/{project_one_id}/tasks/{task['id']}",
        headers=owner_headers,
    )
    assert detail.status_code == 200
    assert detail.json()["title"] == "Scoped Task"

    # Cross-project lookup -> 404
    assert (
        tasks_client.get(
            f"/projects/{project_two_id}/tasks/{task['id']}",
            headers=owner_headers,
        ).status_code
        == 404
    )

    # Missing task -> 404
    assert (
        tasks_client.get(
            f"/projects/{project_one_id}/tasks/99999",
            headers=owner_headers,
        ).status_code
        == 404
    )

    # Non-member -> 403
    assert (
        tasks_client.get(
            f"/projects/{project_one_id}/tasks/{task['id']}",
            headers=outsider_headers,
        ).status_code
        == 403
    )


def test_update_and_delete_task_creator_and_owner_permissions(tasks_client: TestClient) -> None:
    """Only team owner or task creator can update/delete tasks."""
    owner, owner_headers = _register_and_login(tasks_client, "owner4", "owner4@example.com")
    alice, alice_headers = _register_and_login(tasks_client, "alice4", "alice4@example.com")
    bob, bob_headers = _register_and_login(tasks_client, "bob4", "bob4@example.com")
    outsider, outsider_headers = _register_and_login(tasks_client, "outsider4", "outsider4@example.com")

    _, project_id = _setup_team_and_project(
        tasks_client, owner_headers, [alice["email"], bob["email"]]
    )

    alice_task_1 = tasks_client.post(
        f"/projects/{project_id}/tasks",
        json={"title": "Alice Task 1", "priority": "low"},
        headers=alice_headers,
    ).json()
    alice_task_2 = tasks_client.post(
        f"/projects/{project_id}/tasks",
        json={"title": "Alice Task 2"},
        headers=alice_headers,
    ).json()

    # Bob (neither creator nor owner) cannot update or delete Alice's task -> 403
    assert (
        tasks_client.put(
            f"/projects/{project_id}/tasks/{alice_task_1['id']}",
            json={"status": "done"},
            headers=bob_headers,
        ).status_code
        == 403
    )
    assert (
        tasks_client.delete(
            f"/projects/{project_id}/tasks/{alice_task_1['id']}",
            headers=bob_headers,
        ).status_code
        == 403
    )

    # Outsider cannot update or delete -> 403
    assert (
        tasks_client.put(
            f"/projects/{project_id}/tasks/{alice_task_1['id']}",
            json={"status": "done"},
            headers=outsider_headers,
        ).status_code
        == 403
    )

    # Alice (creator) partially updates her task and assigns Bob
    updated_by_creator = tasks_client.put(
        f"/projects/{project_id}/tasks/{alice_task_1['id']}",
        json={"status": "in_progress", "assigned_to": bob["id"]},
        headers=alice_headers,
    )
    assert updated_by_creator.status_code == 200
    assert updated_by_creator.json()["status"] == "in_progress"
    assert updated_by_creator.json()["priority"] == "low"
    assert updated_by_creator.json()["assigned_to"] == bob["id"]
    assert updated_by_creator.json()["assignee"]["username"] == "bob4"

    # Assigning to an outsider during update -> 400
    assert (
        tasks_client.put(
            f"/projects/{project_id}/tasks/{alice_task_1['id']}",
            json={"assigned_to": outsider["id"]},
            headers=alice_headers,
        ).status_code
        == 400
    )

    # Team owner can update Alice's task even though Alice created it
    updated_by_owner = tasks_client.put(
        f"/projects/{project_id}/tasks/{alice_task_1['id']}",
        json={"status": "done", "assigned_to": None},
        headers=owner_headers,
    )
    assert updated_by_owner.status_code == 200
    assert updated_by_owner.json()["status"] == "done"
    assert updated_by_owner.json()["assigned_to"] is None
    assert updated_by_owner.json()["assignee"] is None

    # Invalid partial update values -> 422
    assert (
        tasks_client.put(
            f"/projects/{project_id}/tasks/{alice_task_1['id']}",
            json={"title": None},
            headers=owner_headers,
        ).status_code
        == 422
    )

    # Creator deletes alice_task_1 -> 204
    assert (
        tasks_client.delete(
            f"/projects/{project_id}/tasks/{alice_task_1['id']}",
            headers=alice_headers,
        ).status_code
        == 204
    )
    assert (
        tasks_client.get(
            f"/projects/{project_id}/tasks/{alice_task_1['id']}",
            headers=alice_headers,
        ).status_code
        == 404
    )

    # Owner deletes alice_task_2 -> 204
    assert (
        tasks_client.delete(
            f"/projects/{project_id}/tasks/{alice_task_2['id']}",
            headers=owner_headers,
        ).status_code
        == 204
    )
    assert (
        tasks_client.get(
            f"/projects/{project_id}/tasks/{alice_task_2['id']}",
            headers=owner_headers,
        ).status_code
        == 404
    )

    # Ensure owner user was created properly (sanity check)
    assert owner["username"] == "owner4"
