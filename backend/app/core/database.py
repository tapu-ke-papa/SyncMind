"""SQLAlchemy database engine, session factory, and connection health helpers."""

from collections.abc import Generator
import sys

from sqlalchemy import Engine, create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.exc import ArgumentError, SQLAlchemyError
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.core.config import Settings, settings


class Base(DeclarativeBase):
    """Base class for future SQLAlchemy ORM models."""


_engine: Engine | None = None
_session_factory: sessionmaker[Session] | None = None


def _build_engine(app_settings: Settings) -> Engine:
    """Build a SQLAlchemy Engine from the provided settings without hardcoding credentials."""
    db_url = app_settings.sqlalchemy_database_url
    if not db_url:
        raise RuntimeError(
            "Database is not configured. Set DATABASE_URL or POSTGRES_USER and "
            "POSTGRES_PASSWORD in backend/.env."
        )

    parsed_url = make_url(db_url)
    connect_args: dict[str, object] = {}
    if parsed_url.drivername.startswith("postgresql"):
        connect_args["connect_timeout"] = 5

    return create_engine(db_url, pool_pre_ping=True, connect_args=connect_args)


def get_engine() -> Engine:
    """Create or return the cached SQLAlchemy Engine."""
    global _engine
    if _engine is None:
        _engine = _build_engine(settings)
    return _engine


def get_session_factory() -> sessionmaker[Session]:
    """Create or return the SQLAlchemy sessionmaker bound to the engine."""
    global _session_factory
    if _session_factory is None:
        _session_factory = sessionmaker(
            autocommit=False,
            autoflush=False,
            bind=get_engine(),
        )
    return _session_factory


def reset_db_state() -> None:
    """Dispose and reset cached engine/sessionmaker (useful in tests)."""
    global _engine, _session_factory
    if _engine is not None:
        _engine.dispose()
    _engine = None
    _session_factory = None


def get_db() -> Generator[Session, None, None]:
    """Yield a SQLAlchemy database session for FastAPI route dependencies."""
    session_local = get_session_factory()
    db = session_local()
    try:
        yield db
    finally:
        db.close()


def _format_connection_error(exc: Exception) -> str:
    """Return a clear, credential-safe diagnostic message for database connection failures."""
    raw_message = str(getattr(exc, "orig", exc))
    lowered = raw_message.lower()

    if "password authentication failed" in lowered:
        return "PostgreSQL authentication failed. Verify the username and password in backend/.env."
    if "does not exist" in lowered and "database" in lowered:
        return "Target PostgreSQL database does not exist. Create the database or update DATABASE_URL."
    if "connection refused" in lowered or "could not connect" in lowered or "timeout" in lowered:
        return (
            "Unable to reach PostgreSQL server. Verify that PostgreSQL is running and "
            "the host/port in backend/.env are correct."
        )
    if "no module named" in lowered:
        return "PostgreSQL database driver is missing. Ensure psycopg[binary] is installed."

    return f"PostgreSQL connection failed: {exc.__class__.__name__}"


def check_database_connection(app_settings: Settings | None = None) -> tuple[bool, str]:
    """
    Test PostgreSQL connectivity by executing `SELECT 1`.

    Returns `(True, message)` only if the query succeeds, or `(False, error_detail)`
    with a clear, credential-safe error explanation.
    """
    active_settings = app_settings or settings
    if not active_settings.sqlalchemy_database_url:
        return (
            False,
            "Database is not configured. Copy backend/.env.example to backend/.env and set DATABASE_URL.",
        )

    temp_engine: Engine | None = None
    try:
        if app_settings is None:
            engine = get_engine()
        else:
            temp_engine = _build_engine(app_settings)
            engine = temp_engine

        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
        return True, "PostgreSQL connection verified."
    except ArgumentError:
        return (
            False,
            "Invalid DATABASE_URL format. Expected postgresql+psycopg://user:password@host:port/dbname.",
        )
    except (SQLAlchemyError, RuntimeError, OSError) as exc:
        return False, _format_connection_error(exc)
    finally:
        if temp_engine is not None:
            temp_engine.dispose()


if __name__ == "__main__":
    ok, message = check_database_connection()
    print(f"Database check: {'OK' if ok else 'FAILED'} - {message}")
    sys.exit(0 if ok else 1)
