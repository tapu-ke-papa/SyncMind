"""Local end-to-end demo script showcasing all Person 3 Teamski AI features."""

import asyncio
import json

from teamski_ai import (
    ChatMessage,
    GitHubActivity,
    GitHubCommit,
    GitHubPullRequest,
    ProjectContext,
    TaskItem,
    TeamskiAgent,
    analyze_progress,
    detect_missing_components,
    explain_code_changes,
    generate_response,
    generate_tasks,
    summarize_discussion,
)


def sample_hackathon_context() -> ProjectContext:
    return ProjectContext(
        project_id="teamski-demo",
        project_name="Teamski",
        description="AI-powered collaboration assistant for hackathon teams.",
        architecture_notes=(
            "Person 1 builds React UI, Person 2 builds FastAPI + PostgreSQL + GitHub sync, "
            "Person 3 builds Teamski AI module (RAG context + LLM agent)."
        ),
        requirements=[
            "Shared AI assistant per team channel retaining project context",
            "GitHub commit and pull request tracking with code change explanations",
            "Automatic task generation and progress summaries",
            "Missing component detection before final demo",
        ],
        tasks=[
            TaskItem(
                title="Setup FastAPI & PostgreSQL schema",
                description="Users, channels, messages, tasks, and GitHub cache tables.",
                status="done",
                priority="high",
                assignee="Person 2",
                role="Backend",
            ),
            TaskItem(
                title="Build shared team chat dashboard",
                description="Channel view displaying teammate messages and AI replies.",
                status="in_progress",
                priority="high",
                assignee="Person 1",
                role="Frontend",
            ),
            TaskItem(
                title="Implement shared AI module",
                description="Q&A, summarization, task suggestions, progress, code review, gaps.",
                status="done",
                priority="high",
                assignee="Person 3",
                role="AI/ML",
            ),
        ],
        discussions=[
            ChatMessage(
                channel_id="general",
                author="Person 2 (Backend)",
                role="Backend",
                content="Added GET /api/projects/{id}/context and POST /api/github/sync endpoints.",
            ),
            ChatMessage(
                channel_id="general",
                author="Person 1 (Frontend)",
                role="Frontend",
                content="Working on the dashboard; need the exact JSON shape for AI task suggestions.",
            ),
        ],
        github_activity=GitHubActivity(
            repo_name="hackathon/teamski",
            commits=[
                GitHubCommit(
                    sha="f4e8129",
                    message="feat(github): sync commits and PRs from GitHub REST API",
                    author="Person 2",
                    files_changed=["backend/services/github_service.py", "backend/routes/github.py"],
                    diff_summary="Fetches latest 20 commits and open PRs using httpx.",
                )
            ],
            pull_requests=[
                GitHubPullRequest(
                    number=12,
                    title="Connect React chat panel to /ai/chat",
                    author="Person 1",
                    state="open",
                    description="Renders AI responses and citations inside the sidebar.",
                    files_changed=["frontend/src/components/AIChatPanel.tsx"],
                )
            ],
        ),
    )


async def run_demo() -> None:
    agent = TeamskiAgent()
    ctx = sample_hackathon_context()
    print(f"Active LLM provider: {agent.llm.provider_name}\n")

    print("1) Frontend teammate asks about Backend APIs:")
    r1 = await generate_response(
        "Which backend endpoints are available for syncing GitHub and getting project context?",
        context=ctx,
        user_name="Person 1",
        user_role="Frontend",
        agent=agent,
    )
    print(r1.answer, "\n")

    print("2) Discussion Summary:")
    summary = await summarize_discussion(context=ctx, agent=agent)
    print(json.dumps(summary.model_dump(), indent=2), "\n")

    print("3) Suggested Tasks:")
    tasks = await generate_tasks(context=ctx, max_tasks=3, agent=agent)
    print(json.dumps(tasks.model_dump(), indent=2), "\n")

    print("4) Progress Analysis:")
    progress = await analyze_progress(context=ctx, agent=agent)
    print(json.dumps(progress.model_dump(), indent=2), "\n")

    print("5) GitHub Code Change Explanation:")
    code_exp = await explain_code_changes(context=ctx, agent=agent)
    print(json.dumps(code_exp.model_dump(), indent=2), "\n")

    print("6) Missing Components Report:")
    gaps = await detect_missing_components(context=ctx, agent=agent)
    print(json.dumps(gaps.model_dump(), indent=2))


if __name__ == "__main__":
    asyncio.run(run_demo())
