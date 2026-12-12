"""Tests for Team management APIs and membership permissions."""

from collections.abc import Generator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.config import settings
from app.core.database import Base, get_db
from app.main import app
from app.models.team_member import TeamMember


@pytest.fixture
def teams_client(
    monkeypatch: pytest.MonkeyPatch,
) -> Generator[tuple[TestClient, sessionmaker[Session]], None, None]:
    """Provide a TestClient backed by an isolated in-memory SQLite database."""
    monkeypatch.setattr(settings, "SECRET_KEY", "test-only-teams-secret-key-at-least-32-bytes")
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


def test_team_endpoints_require_authentication(
    teams_client: tuple[TestClient, sessionmaker[Session]],
) -> None:
    """All /teams endpoints must return HTTP 401 when unauthenticated."""
    client, _ = teams_client
    assert client.post("/teams/", json={"name": "Alpha"}).status_code == 401
    assert client.get("/teams/").status_code == 401
    assert client.get("/teams/1").status_code == 401
    assert client.post("/teams/1/members", json={"email": "a@example.com"}).status_code == 401
    assert client.delete("/teams/1/members/1").status_code == 401


def test_create_and_list_teams_with_roles(
    teams_client: tuple[TestClient, sessionmaker[Session]],
) -> None:
    """Creator becomes owner and GET /teams/ returns only teams the user belongs to."""
    client, _ = teams_client
    _, owner_headers = _register_and_login(client, "owner_user", "owner@example.com")
    member_user, member_headers = _register_and_login(client, "member_user", "member@example.com")
    _, outsider_headers = _register_and_login(client, "outsider", "outsider@example.com")

    # Blank name rejected
    assert client.post("/teams/", json={"name": "   "}, headers=owner_headers).status_code == 422

    create_resp = client.post(
        "/teams/",
        json={"name": "Hackathon Alpha", "description": "AI teamwork project"},
        headers=owner_headers,
    )
    assert create_resp.status_code == 201
    team_data = create_resp.json()
    assert team_data["name"] == "Hackathon Alpha"
    assert team_data["description"] == "AI teamwork project"
    assert team_data["role"] == "owner"

    # Owner adds member_user
    add_resp = client.post(
        f"/teams/{team_data['id']}/members",
        json={"email": member_user["email"]},
        headers=owner_headers,
    )
    assert add_resp.status_code == 201
    assert add_resp.json()["role"] == "member"

    # Owner creates a second team
    second_resp = client.post(
        "/teams/",
        json={"name": "Private Team"},
        headers=owner_headers,
    )
    assert second_resp.status_code == 201

    owner_teams = client.get("/teams/", headers=owner_headers).json()
    assert len(owner_teams) == 2
    assert all(t["role"] == "owner" for t in owner_teams)

    member_teams = client.get("/teams/", headers=member_headers).json()
    assert len(member_teams) == 1
    assert member_teams[0]["id"] == team_data["id"]
    assert member_teams[0]["role"] == "member"

    outsider_teams = client.get("/teams/", headers=outsider_headers).json()
    assert outsider_teams == []


def test_get_team_detail_permissions_and_public_fields(
    teams_client: tuple[TestClient, sessionmaker[Session]],
) -> None:
    """Only team members can view team details, and password hashes are never exposed."""
    client, _ = teams_client
    owner_user, owner_headers = _register_and_login(client, "alice", "alice@example.com")
    member_user, member_headers = _register_and_login(client, "bob", "bob@example.com")
    _, outsider_headers = _register_and_login(client, "charlie", "charlie@example.com")

    team_id = client.post(
        "/teams/",
        json={"name": "SyncMind Builders", "description": "Core team"},
        headers=owner_headers,
    ).json()["id"]

    client.post(
        f"/teams/{team_id}/members",
        json={"email": member_user["email"]},
        headers=owner_headers,
    )

    # Member can access team details
    detail_resp = client.get(f"/teams/{team_id}", headers=member_headers)
    assert detail_resp.status_code == 200
    detail = detail_resp.json()
    assert detail["id"] == team_id
    assert detail["role"] == "member"
    assert len(detail["members"]) == 2
    member_ids = {m["user_id"] for m in detail["members"]}
    assert member_ids == {owner_user["id"], member_user["id"]}
    for member in detail["members"]:
        assert "hashed_password" not in member

    # Non-member receives 403 Forbidden
    assert client.get(f"/teams/{team_id}", headers=outsider_headers).status_code == 403

    # Missing team receives 404 Not Found
    assert client.get("/teams/99999", headers=owner_headers).status_code == 404


def test_add_member_permissions_duplicates_and_missing_resources(
    teams_client: tuple[TestClient, sessionmaker[Session]],
) -> None:
    """Only owners can add existing users, and duplicate memberships return 409."""
    client, _ = teams_client
    owner_user, owner_headers = _register_and_login(client, "lead", "lead@example.com")
    member_user, member_headers = _register_and_login(client, "dev1", "dev1@example.com")
    other_user, outsider_headers = _register_and_login(client, "dev2", "dev2@example.com")

    team_id = client.post(
        "/teams/",
        json={"name": "API Squad"},
        headers=owner_headers,
    ).json()["id"]

    # Owner adds dev1
    resp = client.post(
        f"/teams/{team_id}/members",
        json={"email": "DEV1@example.com"},
        headers=owner_headers,
    )
    assert resp.status_code == 201
    assert resp.json()["user_id"] == member_user["id"]
    assert resp.json()["role"] == "member"

    # Duplicate membership -> 409
    dup_resp = client.post(
        f"/teams/{team_id}/members",
        json={"email": member_user["email"]},
        headers=owner_headers,
    )
    assert dup_resp.status_code == 409

    # Owner cannot add self again -> 409
    self_dup = client.post(
        f"/teams/{team_id}/members",
        json={"email": owner_user["email"]},
        headers=owner_headers,
    )
    assert self_dup.status_code == 409

    # Non-owner member cannot add members -> 403
    member_add = client.post(
        f"/teams/{team_id}/members",
        json={"email": other_user["email"]},
        headers=member_headers,
    )
    assert member_add.status_code == 403

    # Non-member cannot add members -> 403
    outsider_add = client.post(
        f"/teams/{team_id}/members",
        json={"email": other_user["email"]},
        headers=outsider_headers,
    )
    assert outsider_add.status_code == 403

    # Unknown target user -> 404
    missing_user = client.post(
        f"/teams/{team_id}/members",
        json={"email": "nobody@example.com"},
        headers=owner_headers,
    )
    assert missing_user.status_code == 404

    # Missing team -> 404
    missing_team = client.post(
        "/teams/99999/members",
        json={"email": other_user["email"]},
        headers=owner_headers,
    )
    assert missing_team.status_code == 404


def test_remove_member_and_sole_owner_protection(
    teams_client: tuple[TestClient, sessionmaker[Session]],
) -> None:
    """Owner can remove members, non-owners get 403, and sole owner cannot remove self."""
    client, session_factory = teams_client
    owner_user, owner_headers = _register_and_login(client, "founder", "founder@example.com")
    member_user, member_headers = _register_and_login(client, "helper", "helper@example.com")
    co_owner_user, _ = _register_and_login(client, "coowner", "coowner@example.com")

    team_id = client.post(
        "/teams/",
        json={"name": "Founders"},
        headers=owner_headers,
    ).json()["id"]

    client.post(
        f"/teams/{team_id}/members",
        json={"email": member_user["email"]},
        headers=owner_headers,
    )

    # Non-owner member cannot remove anyone -> 403
    forbidden = client.delete(
        f"/teams/{team_id}/members/{owner_user['id']}",
        headers=member_headers,
    )
    assert forbidden.status_code == 403

    # Sole owner cannot remove themselves -> 400
    sole_owner_self_remove = client.delete(
        f"/teams/{team_id}/members/{owner_user['id']}",
        headers=owner_headers,
    )
    assert sole_owner_self_remove.status_code == 400
    assert "only owner" in sole_owner_self_remove.json()["detail"].lower()

    # Owner removes member -> 204
    remove_member = client.delete(
        f"/teams/{team_id}/members/{member_user['id']}",
        headers=owner_headers,
    )
    assert remove_member.status_code == 204

    # Removed member no longer has access
    assert client.get(f"/teams/{team_id}", headers=member_headers).status_code == 403

    # Removing non-existent member -> 404
    assert (
        client.delete(
            f"/teams/{team_id}/members/{member_user['id']}",
            headers=owner_headers,
        ).status_code
        == 404
    )

    # Removing from missing team -> 404
    assert (
        client.delete(
            f"/teams/99999/members/{member_user['id']}",
            headers=owner_headers,
        ).status_code
        == 404
    )

    # If a second owner exists, the first owner IS allowed to remove themselves
    with session_factory() as db:
        db.add(TeamMember(user_id=co_owner_user["id"], team_id=team_id, role="owner"))
        db.commit()

    self_leave = client.delete(
        f"/teams/{team_id}/members/{owner_user['id']}",
        headers=owner_headers,
    )
    assert self_leave.status_code == 204
