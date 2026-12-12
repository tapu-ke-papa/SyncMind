"""Unit tests for shared context retrieval and multi-user channel memory."""

from pathlib import Path

from teamski_ai.context.memory import SharedMemoryStore
from teamski_ai.context.retriever import ContextRetriever
from teamski_ai.schemas import (
    ChatMessage,
    GitHubActivity,
    GitHubCommit,
    ProjectContext,
    TaskItem,
)


def _sample_context() -> ProjectContext:
    return ProjectContext(
        project_id="teamski-mvp",
        project_name="Teamski",
        description="AI-powered collaboration platform for hackathon teams.",
        architecture_notes="React frontend + FastAPI backend + PostgreSQL + AI Agent module.",
        requirements=[
            "Shared AI assistant across team channels",
            "GitHub commit and pull request tracking",
            "Automatic task generation from requirements",
        ],
        tasks=[
            TaskItem(
                title="Create /api/tasks endpoint",
                description="FastAPI CRUD endpoints for task management.",
                status="done",
                priority="high",
                role="Backend",
                assignee="Person 2",
            ),
            TaskItem(
                title="Build React dashboard UI",
                description="Render tasks and AI chat feed.",
                status="in_progress",
                priority="high",
                role="Frontend",
                assignee="Person 1",
            ),
        ],
        discussions=[
            ChatMessage(
                channel_id="general",
                author="Alex",
                role="Backend",
                content="We exposed GET /api/tasks and POST /api/messages on port 8000.",
            )
        ],
        github_activity=GitHubActivity(
            repo_name="hackathon/teamski",
            commits=[
                GitHubCommit(
                    sha="abc1234567",
                    message="feat(api): add /api/tasks and /api/github/sync routes",
                    author="Alex",
                    files_changed=["backend/routes/tasks.py", "backend/routes/github.py"],
                    diff_summary="Added FastAPI router for tasks and GitHub commit syncing.",
                )
            ],
        ),
    )


def test_retriever_ranks_relevant_chunks() -> None:
    retriever = ContextRetriever()
    ctx = _sample_context()

    citations = retriever.retrieve("Which backend API endpoints are available for tasks?", ctx, top_k=4)

    assert len(citations) > 0
    combined = " ".join(c.snippet for c in citations)
    assert "/api/tasks" in combined


def test_memory_merges_and_persists(tmp_path: Path) -> None:
    store_file = tmp_path / "memory.json"
    store = SharedMemoryStore(max_history=10, storage_path=store_file)
    ctx = _sample_context()
    store.set_context(ctx)

    store.add_message(
        "teamski-mvp",
        ChatMessage(
            channel_id="general",
            author="Maya",
            role="Frontend",
            content="Does /api/tasks return assignee names?",
        ),
    )

    reloaded = SharedMemoryStore(max_history=10, storage_path=store_file)
    merged = reloaded.merge_context("teamski-mvp", "general", None)

    assert merged.project_name == "Teamski"
    assert any("assignee names" in msg.content for msg in merged.discussions)
