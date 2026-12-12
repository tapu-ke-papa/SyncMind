"""Tests for Project Messaging APIs, pagination, and deletion permissions."""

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
def messages_client(
    monkeypatch: pytest.MonkeyPatch,
) -> Generator[TestClient, None, None]:
    """Provide a TestClient backed by an isolated in-memory SQLite database."""
    monkeypatch.setattr(settings, "SECRET_KEY", "test-only-messages-secret-key-at-least-32-bytes")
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
    project_name: str = "SyncMind Chat",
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


def test_message_endpoints_require_authentication(messages_client: TestClient) -> None:
    """All message endpoints must return HTTP 401 when unauthenticated."""
    assert messages_client.post("/projects/1/messages", json={"content": "Hi"}).status_code == 401
    assert messages_client.get("/projects/1/messages").status_code == 401
    assert messages_client.get("/projects/1/messages/1").status_code == 401
    assert messages_client.delete("/projects/1/messages/1").status_code == 401


def test_create_message_and_validation(messages_client: TestClient) -> None:
    """Team members can post messages; non-members get 403; blank/oversized get 422."""
    _, owner_headers = _register_and_login(messages_client, "owner", "owner@example.com")
    member, member_headers = _register_and_login(messages_client, "member", "member@example.com")
    _, outsider_headers = _register_and_login(messages_client, "outsider", "outsider@example.com")

    _, project_id = _setup_team_and_project(messages_client, owner_headers, [member["email"]])

    # Member posts message
    resp = messages_client.post(
        f"/projects/{project_id}/messages",
        json={"content": "  Hello hackathon team!  "},
        headers=member_headers,
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["project_id"] == project_id
    assert data["user_id"] == member["id"]
    assert data["content"] == "Hello hackathon team!"
    assert data["user"]["username"] == "member"
    assert "hashed_password" not in data["user"]

    # Non-member cannot post -> 403
    assert (
        messages_client.post(
            f"/projects/{project_id}/messages",
            json={"content": "Intruder message"},
            headers=outsider_headers,
        ).status_code
        == 403
    )

    # Non-existent project -> 404
    assert (
        messages_client.post(
            "/projects/99999/messages",
            json={"content": "Missing project"},
            headers=owner_headers,
        ).status_code
        == 404
    )

    # Blank / whitespace-only content -> 422
    assert (
        messages_client.post(
            f"/projects/{project_id}/messages",
            json={"content": "   "},
            headers=member_headers,
        ).status_code
        == 422
    )

    # Oversized content (> 4000 chars) -> 422
    assert (
        messages_client.post(
            f"/projects/{project_id}/messages",
            json={"content": "a" * 4001},
            headers=member_headers,
        ).status_code
        == 422
    )


def test_list_messages_oldest_first_and_pagination(messages_client: TestClient) -> None:
    """GET /projects/{id}/messages returns oldest-first messages and supports limit/offset."""
    _, owner_headers = _register_and_login(messages_client, "owner2", "owner2@example.com")
    member, member_headers = _register_and_login(messages_client, "member2", "member2@example.com")
    _, outsider_headers = _register_and_login(messages_client, "outsider2", "outsider2@example.com")

    _, project_id = _setup_team_and_project(messages_client, owner_headers, [member["email"]])

    for idx in range(1, 6):
        resp = messages_client.post(
            f"/projects/{project_id}/messages",
            json={"content": f"Message {idx}"},
            headers=owner_headers if idx % 2 else member_headers,
        )
        assert resp.status_code == 201

    all_msgs = messages_client.get(
        f"/projects/{project_id}/messages",
        headers=member_headers,
    )
    assert all_msgs.status_code == 200
    assert [m["content"] for m in all_msgs.json()] == [
        "Message 1",
        "Message 2",
        "Message 3",
        "Message 4",
        "Message 5",
    ]

    page = messages_client.get(
        f"/projects/{project_id}/messages?limit=2&offset=2",
        headers=member_headers,
    )
    assert page.status_code == 200
    assert [m["content"] for m in page.json()] == ["Message 3", "Message 4"]

    # Non-member rejected -> 403
    assert (
        messages_client.get(
            f"/projects/{project_id}/messages",
            headers=outsider_headers,
        ).status_code
        == 403
    )


def test_get_message_detail_and_cross_project_404(messages_client: TestClient) -> None:
    """GET message detail returns 200 for members and 404 for missing or cross-project IDs."""
    _, owner_headers = _register_and_login(messages_client, "owner3", "owner3@example.com")
    member, member_headers = _register_and_login(messages_client, "member3", "member3@example.com")
    _, outsider_headers = _register_and_login(messages_client, "outsider3", "outsider3@example.com")

    team_id, project_one_id = _setup_team_and_project(
        messages_client, owner_headers, [member["email"]], "Project One"
    )
    project_two_id = messages_client.post(
        "/projects/",
        json={"team_id": team_id, "name": "Project Two"},
        headers=owner_headers,
    ).json()["id"]

    msg = messages_client.post(
        f"/projects/{project_one_id}/messages",
        json={"content": "Scoped to project one"},
        headers=member_headers,
    ).json()

    # Member reads message detail
    detail = messages_client.get(
        f"/projects/{project_one_id}/messages/{msg['id']}",
        headers=owner_headers,
    )
    assert detail.status_code == 200
    assert detail.json()["content"] == "Scoped to project one"

    # Message from project one accessed via project two URL -> 404
    assert (
        messages_client.get(
            f"/projects/{project_two_id}/messages/{msg['id']}",
            headers=owner_headers,
        ).status_code
        == 404
    )

    # Missing message ID -> 404
    assert (
        messages_client.get(
            f"/projects/{project_one_id}/messages/99999",
            headers=owner_headers,
        ).status_code
        == 404
    )

    # Non-member -> 403
    assert (
        messages_client.get(
            f"/projects/{project_one_id}/messages/{msg['id']}",
            headers=outsider_headers,
        ).status_code
        == 403
    )


def test_delete_message_permissions(messages_client: TestClient) -> None:
    """Authors and team owners can delete messages; other members cannot."""
    _, owner_headers = _register_and_login(messages_client, "owner4", "owner4@example.com")
    alice, alice_headers = _register_and_login(messages_client, "alice4", "alice4@example.com")
    bob, bob_headers = _register_and_login(messages_client, "bob4", "bob4@example.com")
    _, outsider_headers = _register_and_login(messages_client, "outsider4", "outsider4@example.com")

    _, project_id = _setup_team_and_project(
        messages_client, owner_headers, [alice["email"], bob["email"]]
    )

    alice_msg_1 = messages_client.post(
        f"/projects/{project_id}/messages",
        json={"content": "Alice message 1"},
        headers=alice_headers,
    ).json()
    alice_msg_2 = messages_client.post(
        f"/projects/{project_id}/messages",
        json={"content": "Alice message 2"},
        headers=alice_headers,
    ).json()

    # Bob (regular member) cannot delete Alice's message -> 403
    assert (
        messages_client.delete(
            f"/projects/{project_id}/messages/{alice_msg_1['id']}",
            headers=bob_headers,
        ).status_code
        == 403
    )

    # Outsider cannot delete -> 403
    assert (
        messages_client.delete(
            f"/projects/{project_id}/messages/{alice_msg_1['id']}",
            headers=outsider_headers,
        ).status_code
        == 403
    )

    # Alice deletes her own message -> 204
    assert (
        messages_client.delete(
            f"/projects/{project_id}/messages/{alice_msg_1['id']}",
            headers=alice_headers,
        ).status_code
        == 204
    )
    assert (
        messages_client.get(
            f"/projects/{project_id}/messages/{alice_msg_1['id']}",
            headers=alice_headers,
        ).status_code
        == 404
    )

    # Team owner deletes Alice's second message -> 204
    assert (
        messages_client.delete(
            f"/projects/{project_id}/messages/{alice_msg_2['id']}",
            headers=owner_headers,
        ).status_code
        == 204
    )
    assert (
        messages_client.get(
            f"/projects/{project_id}/messages/{alice_msg_2['id']}",
            headers=owner_headers,
        ).status_code
        == 404
    )
