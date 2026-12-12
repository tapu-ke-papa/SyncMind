"""Tests for user registration, login, JWT tokens, and protected /auth/me endpoint."""

from collections.abc import Generator
from datetime import timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.config import settings
from app.core.database import Base, get_db
from app.core.security import create_access_token, verify_password
from app.main import app
from app.models.user import User


@pytest.fixture
def auth_client(monkeypatch: pytest.MonkeyPatch) -> Generator[tuple[TestClient, sessionmaker[Session]], None, None]:
    """Provide a FastAPI TestClient backed by an isolated in-memory SQLite database."""
    monkeypatch.setattr(settings, "SECRET_KEY", "test-only-jwt-signing-secret-key-at-least-32-bytes")
    monkeypatch.setattr(settings, "JWT_ALGORITHM", "HS256")
    monkeypatch.setattr(settings, "ACCESS_TOKEN_EXPIRE_MINUTES", 30)

    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    monkeypatch.setattr("app.main.get_engine", lambda: engine)
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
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


def test_register_success_hashes_password_and_hides_hash(
    auth_client: tuple[TestClient, sessionmaker[Session]],
) -> None:
    """POST /auth/register should create a user with a bcrypt hash and return public info only."""
    client, session_factory = auth_client
    response = client.post(
        "/auth/register",
        json={
            "username": "ansh_dev",
            "email": "Ansh@Example.com",
            "password": "StrongPassword123",
        },
    )
    assert response.status_code == 201
    data = response.json()
    assert data["username"] == "ansh_dev"
    assert data["email"] == "ansh@example.com"
    assert "id" in data
    assert "created_at" in data
    assert "hashed_password" not in data
    assert "password" not in data

    with session_factory() as db:
        user = db.scalar(select(User).where(User.email == "ansh@example.com"))
        assert user is not None
        assert user.hashed_password != "StrongPassword123"
        assert user.hashed_password.startswith("$2")
        assert verify_password("StrongPassword123", user.hashed_password) is True


def test_register_duplicate_email_returns_409(
    auth_client: tuple[TestClient, sessionmaker[Session]],
) -> None:
    """Registering with an already-used email should return HTTP 409 Conflict."""
    client, _ = auth_client
    payload = {
        "username": "alice",
        "email": "alice@example.com",
        "password": "StrongPassword123",
    }
    assert client.post("/auth/register", json=payload).status_code == 201

    duplicate = client.post(
        "/auth/register",
        json={
            "username": "alice_two",
            "email": "ALICE@example.com",
            "password": "AnotherPassword123",
        },
    )
    assert duplicate.status_code == 409
    assert "email" in duplicate.json()["detail"].lower()


def test_register_duplicate_username_returns_409(
    auth_client: tuple[TestClient, sessionmaker[Session]],
) -> None:
    """Registering with an already-taken username should return HTTP 409 Conflict."""
    client, _ = auth_client
    assert (
        client.post(
            "/auth/register",
            json={
                "username": "bob_builder",
                "email": "bob1@example.com",
                "password": "StrongPassword123",
            },
        ).status_code
        == 201
    )

    duplicate = client.post(
        "/auth/register",
        json={
            "username": "Bob_Builder",
            "email": "bob2@example.com",
            "password": "StrongPassword123",
        },
    )
    assert duplicate.status_code == 409
    assert "username" in duplicate.json()["detail"].lower()


def test_register_validation_errors(
    auth_client: tuple[TestClient, sessionmaker[Session]],
) -> None:
    """Invalid registration inputs should return HTTP 422 validation errors."""
    client, _ = auth_client
    bad_email = client.post(
        "/auth/register",
        json={
            "username": "valid_user",
            "email": "not-an-email",
            "password": "StrongPassword123",
        },
    )
    assert bad_email.status_code == 422

    short_password = client.post(
        "/auth/register",
        json={
            "username": "valid_user",
            "email": "valid@example.com",
            "password": "short",
        },
    )
    assert short_password.status_code == 422


def test_login_success_and_me_endpoint(
    auth_client: tuple[TestClient, sessionmaker[Session]],
) -> None:
    """Valid login should issue a JWT that grants access to GET /auth/me."""
    client, _ = auth_client
    register_resp = client.post(
        "/auth/register",
        json={
            "username": "teamlead",
            "email": "lead@example.com",
            "password": "StrongPassword123",
        },
    )
    assert register_resp.status_code == 201
    created_user = register_resp.json()

    login_resp = client.post(
        "/auth/login",
        json={
            "email": "lead@example.com",
            "password": "StrongPassword123",
        },
    )
    assert login_resp.status_code == 200
    token_data = login_resp.json()
    assert token_data["token_type"] == "bearer"
    assert isinstance(token_data["access_token"], str)
    assert len(token_data["access_token"]) > 0

    me_resp = client.get(
        "/auth/me",
        headers={"Authorization": f"Bearer {token_data['access_token']}"},
    )
    assert me_resp.status_code == 200
    me_data = me_resp.json()
    assert me_data["id"] == created_user["id"]
    assert me_data["username"] == "teamlead"
    assert me_data["email"] == "lead@example.com"
    assert "hashed_password" not in me_data


def test_login_incorrect_password_and_unknown_email_return_401(
    auth_client: tuple[TestClient, sessionmaker[Session]],
) -> None:
    """Invalid credentials must return HTTP 401 Unauthorized."""
    client, _ = auth_client
    client.post(
        "/auth/register",
        json={
            "username": "devuser",
            "email": "dev@example.com",
            "password": "CorrectPassword123",
        },
    )

    wrong_pw = client.post(
        "/auth/login",
        json={
            "email": "dev@example.com",
            "password": "WrongPassword123",
        },
    )
    assert wrong_pw.status_code == 401

    unknown_email = client.post(
        "/auth/login",
        json={
            "email": "missing@example.com",
            "password": "CorrectPassword123",
        },
    )
    assert unknown_email.status_code == 401


def test_protected_me_without_or_with_invalid_token_returns_401(
    auth_client: tuple[TestClient, sessionmaker[Session]],
) -> None:
    """GET /auth/me must reject missing, malformed, and expired tokens with HTTP 401."""
    client, _ = auth_client

    # Missing Authorization header
    no_token = client.get("/auth/me")
    assert no_token.status_code == 401

    # Invalid / malformed token
    bad_token = client.get(
        "/auth/me",
        headers={"Authorization": "Bearer not.a.valid.jwt"},
    )
    assert bad_token.status_code == 401

    # Expired token
    expired_token = create_access_token(
        subject="1",
        expires_delta=timedelta(minutes=-5),
    )
    expired_resp = client.get(
        "/auth/me",
        headers={"Authorization": f"Bearer {expired_token}"},
    )
    assert expired_resp.status_code == 401
