"""Unit tests for TeamskiAgent and reusable module-level functions."""

import pytest

from teamski_ai.agent import (
    TeamskiAgent,
    analyze_progress,
    detect_missing_components,
    explain_code_changes,
    generate_response,
    generate_tasks,
    summarize_discussion,
)
from teamski_ai.llm.mock import MockLLMProvider
from teamski_ai.schemas import (
    ChatMessage,
    ChatRequest,
    GitHubActivity,
    GitHubCommit,
    GitHubPullRequest,
    ProjectContext,
    TaskItem,
)


def _build_context() -> ProjectContext:
    return ProjectContext(
        project_id="proj-1",
        project_name="Teamski",
        description="Shared AI collaboration assistant for hackathon teams.",
        architecture_notes="FastAPI backend exposes /api/projects, /api/tasks, and /api/github.",
        requirements=[
            "Shared AI assistant with project memory",
            "GitHub commit and PR analysis",
            "Automatic project documentation export",
        ],
        tasks=[
            TaskItem(
                title="Setup FastAPI backend",
                description="Initialize FastAPI and PostgreSQL models.",
                status="done",
                priority="high",
                role="Backend",
            ),
            TaskItem(
                title="Build shared chat UI",
                description="Create team channel chat component in React.",
                status="in_progress",
                priority="high",
                role="Frontend",
            ),
            TaskItem(
                title="Add AI progress endpoint",
                description="Wire backend to AI progress analysis.",
                status="todo",
                priority="medium",
                role="AI/ML",
            ),
        ],
        discussions=[
            ChatMessage(
                channel_id="general",
                author="Sam",
                role="Backend",
                content="PostgreSQL schema for tasks and messages is merged on main.",
            ),
            ChatMessage(
                channel_id="general",
                author="Priya",
                role="Frontend",
                content="Great, I will connect the React dashboard to /api/tasks today.",
            ),
        ],
        github_activity=GitHubActivity(
            repo_name="team/teamski",
            commits=[
                GitHubCommit(
                    sha="1a2b3c4d",
                    message="feat: implement PostgreSQL models for tasks",
                    author="Sam",
                    files_changed=["app/models/task.py"],
                    diff_summary="Added SQLAlchemy Task model with status and priority columns.",
                )
            ],
            pull_requests=[
                GitHubPullRequest(
                    number=7,
                    title="Add task dashboard component",
                    author="Priya",
                    state="open",
                    description="Renders task list by status and assignee.",
                    files_changed=["src/components/TaskBoard.tsx"],
                )
            ],
        ),
    )


@pytest.mark.asyncio
async def test_shared_memory_across_teammates() -> None:
    agent = TeamskiAgent(llm_provider=MockLLMProvider())
    ctx = _build_context()

    first = await generate_response(
        "Explain our backend architecture.",
        context=ctx,
        channel_id="general",
        user_name="Priya",
        user_role="Frontend",
        agent=agent,
    )
    assert first.provider == "mock"
    assert len(first.citations) > 0

    second = await agent.generate_response(
        ChatRequest(
            project_id="proj-1",
            channel_id="general",
            user_name="Jordan",
            user_role="Integration/Testing",
            question="Which API endpoints are available?",
        )
    )
    history = agent.memory.get_channel_history("proj-1", "general")
    assert len(history) >= 4
    assert "Teamski" in second.answer or len(second.citations) > 0


@pytest.mark.asyncio
async def test_summarize_tasks_progress_code_and_gaps() -> None:
    agent = TeamskiAgent(llm_provider=MockLLMProvider())
    ctx = _build_context()

    summary = await summarize_discussion(context=ctx, agent=agent)
    assert summary.summary
    assert len(summary.action_items) > 0

    suggested = await generate_tasks(context=ctx, max_tasks=3, agent=agent)
    assert 1 <= len(suggested.tasks) <= 3

    progress = await analyze_progress(context=ctx, agent=agent)
    assert 0.0 <= progress.completion_percentage <= 100.0
    assert "3 task" in progress.summary

    code_review = await explain_code_changes(context=ctx, agent=agent)
    assert code_review.summary
    assert "Frontend" in code_review.impact_by_role

    gaps = await detect_missing_components(context=ctx, agent=agent)
    assert len(gaps.missing_components) > 0
