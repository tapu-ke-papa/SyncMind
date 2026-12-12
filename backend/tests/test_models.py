"""Validation and relationship tests for SyncMind SQLAlchemy ORM models."""

from datetime import timezone

import pytest
from sqlalchemy import UniqueConstraint, create_engine, event
from sqlalchemy.dialects import postgresql
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, configure_mappers
from sqlalchemy.schema import CreateTable

from app.core.database import Base
from app.models import Message, Project, Task, Team, TeamMember, User
from app.models.common import utc_now


@pytest.fixture
def memory_session() -> Session:
    """Provide an isolated in-memory SQLite session solely for ORM relationship testing."""
    engine = create_engine("sqlite:///:memory:")

    @event.listens_for(engine, "connect")
    def _enable_sqlite_fks(dbapi_conn, _connection_record) -> None:
        cursor = dbapi_conn.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

    Base.metadata.create_all(bind=engine)
    with Session(engine) as session:
        yield session
    engine.dispose()


def test_all_models_registered_and_mappers_valid() -> None:
    """All 6 tables should register on Base.metadata and configure mappers cleanly."""
    configure_mappers()
    expected_tables = {"users", "teams", "team_members", "projects", "messages", "tasks"}
    assert expected_tables.issubset(set(Base.metadata.tables.keys()))


def test_model_columns_constraints_and_indexes() -> None:
    """Verify required columns, nullability, unique constraints, and indexes."""
    tables = Base.metadata.tables

    # User unique columns
    users = tables["users"]
    assert users.c.username.unique is True
    assert users.c.email.unique is True
    assert users.c.hashed_password.nullable is False

    # TeamMember unique constraint on (user_id, team_id)
    team_members = tables["team_members"]
    unique_cols = [
        tuple(c.name for c in constraint.columns)
        for constraint in team_members.constraints
        if isinstance(constraint, UniqueConstraint)
    ]
    assert ("user_id", "team_id") in unique_cols

    # Nullable fields
    assert tables["projects"].c.github_repo_url.nullable is True
    assert tables["tasks"].c.assigned_to.nullable is True
    assert tables["tasks"].c.due_date.nullable is True

    # Composite indexes
    message_indexes = {idx.name for idx in tables["messages"].indexes}
    task_indexes = {idx.name for idx in tables["tasks"].indexes}
    assert "ix_messages_project_created_at" in message_indexes
    assert "ix_tasks_project_status" in task_indexes


def test_postgresql_ddl_compiles_with_utc_timestamps() -> None:
    """PostgreSQL DDL should compile cleanly with TIMESTAMP WITH TIME ZONE columns."""
    dialect = postgresql.dialect()
    for table_name in ("users", "teams", "team_members", "projects", "messages", "tasks"):
        ddl = str(CreateTable(Base.metadata.tables[table_name]).compile(dialect=dialect))
        assert "TIMESTAMP WITH TIME ZONE" in ddl

    assert utc_now().tzinfo == timezone.utc


def test_model_relationships_and_duplicate_membership_prevention(memory_session: Session) -> None:
    """Relationships should link cleanly and duplicate TeamMember rows should be rejected."""
    user = User(username="ansh", email="ansh@example.com", hashed_password="hashed_value")
    team = Team(name="SyncMind Team", description="Hackathon builders")
    memory_session.add_all([user, team])
    memory_session.flush()

    membership = TeamMember(user_id=user.id, team_id=team.id, role="owner")
    project = Project(
        team_id=team.id,
        name="SyncMind Core",
        description="AI collaboration backend",
        github_repo_url=None,
    )
    memory_session.add_all([membership, project])
    memory_session.flush()

    message = Message(project_id=project.id, user_id=user.id, content="Kickoff started!")
    unassigned_task = Task(
        project_id=project.id,
        assigned_to=None,
        title="Design schema",
        description="Finalize models",
        status="todo",
        priority="high",
        due_date=None,
    )
    assigned_task = Task(
        project_id=project.id,
        assigned_to=user.id,
        title="Build API",
        description="Implement endpoints",
        status="in_progress",
        priority="medium",
    )
    memory_session.add_all([message, unassigned_task, assigned_task])
    memory_session.commit()

    # Verify relationship navigation
    memory_session.refresh(user)
    memory_session.refresh(team)
    memory_session.refresh(project)

    assert len(user.team_memberships) == 1
    assert user.team_memberships[0].team.name == "SyncMind Team"
    assert len(team.projects) == 1
    assert len(project.messages) == 1
    assert len(project.tasks) == 2
    assert len(user.assigned_tasks) == 1
    assert user.assigned_tasks[0].title == "Build API"

    # Duplicate (user_id, team_id) must raise IntegrityError
    duplicate_membership = TeamMember(user_id=user.id, team_id=team.id, role="member")
    memory_session.add(duplicate_membership)
    with pytest.raises(IntegrityError):
        memory_session.commit()
    memory_session.rollback()
