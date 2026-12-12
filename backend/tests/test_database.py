"""Tests for PostgreSQL configuration, session dependency, and health checks."""

from pathlib import Path
from unittest.mock import MagicMock

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.exc import OperationalError

from app.core.config import Settings
from app.core.database import check_database_connection, get_db, reset_db_state
from app.dependencies import DbSession, get_db as exported_get_db
from app.main import app


@pytest.fixture(autouse=True)
def _reset_db() -> None:
    """Ensure cached engine/session state does not leak across tests."""
    reset_db_state()
    yield
    reset_db_state()


def test_settings_loads_from_env_file(tmp_path: Path) -> None:
    """Settings should load DATABASE_URL and SECRET_KEY from an .env file."""
    env_file = tmp_path / ".env"
    env_file.write_text(
        "SECRET_KEY=test-secret-value\n"
        "DATABASE_URL=postgresql://sample_user:sample_pass@localhost:5432/syncmind_db\n",
        encoding="utf-8",
    )

    loaded = Settings(_env_file=env_file)
    assert loaded.SECRET_KEY == "test-secret-value"
    assert (
        loaded.sqlalchemy_database_url
        == "postgresql+psycopg://sample_user:sample_pass@localhost:5432/syncmind_db"
    )


def test_check_database_connection_unconfigured() -> None:
    """Unconfigured DB settings must fail clearly without reporting success."""
    unconfigured = Settings(_env_file=None)
    ok, detail = check_database_connection(unconfigured)
    assert ok is False
    assert "not configured" in detail.lower()


def test_check_database_connection_unreachable_hides_credentials() -> None:
    """Unreachable PostgreSQL host/port should fail clearly and never expose password."""
    secret_password = "very_secret_test_password_123"
    unreachable = Settings(
        _env_file=None,
        DATABASE_URL=f"postgresql+psycopg://testuser:{secret_password}@127.0.0.1:59999/syncmind_db",
    )
    ok, detail = check_database_connection(unreachable)
    assert ok is False
    assert secret_password not in detail
    assert "postgresql" in detail.lower()


def test_check_database_connection_auth_error_message(monkeypatch: pytest.MonkeyPatch) -> None:
    """Authentication failures should return a clear diagnostic without leaking secrets."""
    mock_engine = MagicMock()
    mock_engine.connect.side_effect = OperationalError(
        "SELECT 1",
        {},
        Exception('FATAL: password authentication failed for user "demo"'),
    )
    monkeypatch.setattr("app.core.database._build_engine", lambda _s: mock_engine)

    configured = Settings(
        _env_file=None,
        DATABASE_URL="postgresql+psycopg://demo:secret@localhost:5432/syncmind_db",
    )
    ok, detail = check_database_connection(configured)
    assert ok is False
    assert "authentication failed" in detail.lower()
    assert "secret" not in detail


def test_health_db_endpoint_returns_503_when_disconnected(monkeypatch: pytest.MonkeyPatch) -> None:
    """GET /health/db should return 503 when PostgreSQL is unavailable."""
    monkeypatch.setattr(
        "app.main.check_database_connection",
        lambda: (False, "Unable to reach PostgreSQL server."),
    )
    client = TestClient(app)
    response = client.get("/health/db")
    assert response.status_code == 503
    assert response.json() == {
        "status": "disconnected",
        "database": "postgresql",
        "detail": "Unable to reach PostgreSQL server.",
    }


def test_health_db_endpoint_returns_200_when_connected(monkeypatch: pytest.MonkeyPatch) -> None:
    """GET /health/db should return 200 only when check_database_connection succeeds."""
    monkeypatch.setattr(
        "app.main.check_database_connection",
        lambda: (True, "PostgreSQL connection verified."),
    )
    client = TestClient(app)
    response = client.get("/health/db")
    assert response.status_code == 200
    assert response.json() == {
        "status": "connected",
        "database": "postgresql",
        "detail": "PostgreSQL connection verified.",
    }


def test_get_db_dependency_yields_and_closes_session(monkeypatch: pytest.MonkeyPatch) -> None:
    """get_db should yield a session and always close it afterwards."""
    fake_session = MagicMock()
    fake_factory = MagicMock(return_value=fake_session)
    monkeypatch.setattr("app.core.database.get_session_factory", lambda: fake_factory)

    assert exported_get_db is get_db
    assert DbSession is not None

    gen = get_db()
    yielded = next(gen)
    assert yielded is fake_session
    fake_session.close.assert_not_called()

    with pytest.raises(StopIteration):
        next(gen)
    fake_session.close.assert_called_once()


@pytest.mark.anyio
async def test_lifespan_initializes_all_tables(monkeypatch: pytest.MonkeyPatch) -> None:
    """FastAPI lifespan startup should create all registered SQLAlchemy tables."""
    from sqlalchemy import create_engine, inspect
    from app.main import app, lifespan

    engine = create_engine("sqlite:///:memory:")
    monkeypatch.setattr("app.main.get_engine", lambda: engine)

    async with lifespan(app):
        tables = set(inspect(engine).get_table_names())
        assert {"users", "teams", "team_members", "projects", "messages", "tasks"}.issubset(
            tables
        )
    engine.dispose()
