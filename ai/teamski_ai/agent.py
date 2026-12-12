"""Core Teamski AI agent orchestrating shared context, memory, and LLM workflows."""

from typing import Any

from teamski_ai.config import Settings, get_settings
from teamski_ai.context.memory import SharedMemoryStore
from teamski_ai.context.retriever import ContextRetriever
from teamski_ai.llm.base import LLMProvider
from teamski_ai.llm.factory import create_llm_provider
from teamski_ai.prompts import (
    ANALYZE_PROGRESS_SYSTEM_PROMPT,
    CHAT_SYSTEM_PROMPT,
    DETECT_MISSING_SYSTEM_PROMPT,
    EXPLAIN_CODE_SYSTEM_PROMPT,
    GENERATE_TASKS_SYSTEM_PROMPT,
    SUMMARIZE_SYSTEM_PROMPT,
)
from teamski_ai.schemas import (
    AnalyzeProgressRequest,
    ChatMessage,
    ChatRequest,
    ChatResponse,
    CodeChangeExplanation,
    DetectMissingRequest,
    DiscussionSummary,
    ExplainCodeChangesRequest,
    GenerateTasksRequest,
    GitHubCommit,
    GitHubPullRequest,
    MissingComponent,
    MissingComponentsReport,
    PriorityLevel,
    ProgressAnalysis,
    ProjectContext,
    SuggestedTask,
    SummarizeRequest,
    TaskSuggestionResponse,
    TeamRole,
)

_ROLE_MAP: dict[str, TeamRole] = {
    "frontend": "Frontend",
    "ui": "Frontend",
    "react": "Frontend",
    "backend": "Backend",
    "api": "Backend",
    "fastapi": "Backend",
    "ai": "AI/ML",
    "ml": "AI/ML",
    "ai/ml": "AI/ML",
    "llm": "AI/ML",
    "database": "Database",
    "db": "Database",
    "postgres": "Database",
    "postgresql": "Database",
    "testing": "Integration/Testing",
    "qa": "Integration/Testing",
    "integration": "Integration/Testing",
    "integration/testing": "Integration/Testing",
    "general": "General",
}

_PRIORITY_MAP: dict[str, PriorityLevel] = {
    "high": "high",
    "critical": "high",
    "urgent": "high",
    "medium": "medium",
    "normal": "medium",
    "low": "low",
}


def _normalize_role(raw_role: Any) -> TeamRole:
    text = str(raw_role or "General").strip().lower()
    return _ROLE_MAP.get(text, "General")


def _normalize_priority(raw_priority: Any) -> PriorityLevel:
    text = str(raw_priority or "medium").strip().lower()
    return _PRIORITY_MAP.get(text, "medium")


class TeamskiAgent:
    """Shared AI assistant that maintains project context and runs team intelligence workflows."""

    def __init__(
        self,
        llm_provider: LLMProvider | None = None,
        memory: SharedMemoryStore | None = None,
        retriever: ContextRetriever | None = None,
        settings: Settings | None = None,
    ) -> None:
        self.settings = settings or get_settings()
        self.llm = llm_provider or create_llm_provider(self.settings)
        self.memory = memory or SharedMemoryStore(max_history=self.settings.max_history_messages)
        self.retriever = retriever or ContextRetriever()

    def set_project_context(self, context: ProjectContext) -> None:
        """Seed or refresh shared project context in memory."""
        self.memory.set_context(context)

    def get_project_context(self, project_id: str) -> ProjectContext | None:
        """Return currently stored project context."""
        return self.memory.get_context(project_id)

    async def generate_response(self, request: ChatRequest) -> ChatResponse:
        """Answer a teammate's question using shared project context and channel memory."""
        effective_ctx = self.memory.merge_context(
            request.project_id, request.channel_id, request.context
        )
        citations = self.retriever.retrieve(
            request.question,
            effective_ctx,
            top_k=self.settings.retrieval_top_k,
        )

        retrieved_block = (
            "\n".join(f"- [{c.source_type}] {c.snippet}" for c in citations)
            if citations
            else "- No project context entries available yet."
        )
        history_block = self.retriever.format_discussions(
            effective_ctx.discussions, limit=self.settings.max_history_messages
        )

        user_prompt = (
            f"## Project Overview\n{self.retriever.format_overview(effective_ctx)}\n\n"
            f"## Retrieved Project Context\n{retrieved_block}\n\n"
            f"## Recent Channel History (#{request.channel_id})\n{history_block}\n\n"
            f"## Current Teammate\nName: {request.user_name} | Role: {request.user_role}\n\n"
            f"## User Question\n{request.question}"
        )

        answer = await self.llm.generate_text(CHAT_SYSTEM_PROMPT, user_prompt, temperature=0.3)

        if request.save_to_memory:
            self.memory.add_message(
                request.project_id,
                ChatMessage(
                    channel_id=request.channel_id,
                    author=request.user_name,
                    role=request.user_role,
                    content=request.question,
                    is_ai=False,
                ),
            )
            self.memory.add_message(
                request.project_id,
                ChatMessage(
                    channel_id=request.channel_id,
                    author="Teamski AI",
                    role="AI/ML",
                    content=answer,
                    is_ai=True,
                ),
            )

        followups = self._build_followup_suggestions(request.user_role)
        return ChatResponse(
            answer=answer,
            project_id=request.project_id,
            channel_id=request.channel_id,
            provider=self.llm.provider_name,
            citations=citations,
            suggested_followups=followups,
        )

    async def summarize_discussion(self, request: SummarizeRequest) -> DiscussionSummary:
        """Summarize team discussions into key decisions, open questions, and action items."""
        effective_ctx = self.memory.merge_context(
            request.project_id, request.channel_id, request.context
        )
        messages = request.messages if request.messages is not None else effective_ctx.discussions
        discussion_text = self.retriever.format_discussions(messages, limit=40)

        user_prompt = (
            f"## Project Overview\n{self.retriever.format_overview(effective_ctx)}\n\n"
            f"## Team Discussions\n{discussion_text}"
        )
        data = await self.llm.generate_json(SUMMARIZE_SYSTEM_PROMPT, user_prompt)
        return DiscussionSummary(
            summary=str(data.get("summary", "")),
            key_decisions=[str(x) for x in data.get("key_decisions", [])],
            open_questions=[str(x) for x in data.get("open_questions", [])],
            action_items=[str(x) for x in data.get("action_items", [])],
            provider=self.llm.provider_name,
        )

    async def generate_tasks(self, request: GenerateTasksRequest) -> TaskSuggestionResponse:
        """Generate prioritized MVP task suggestions grounded in requirements and current state."""
        effective_ctx = self.memory.merge_context(request.project_id, "general", request.context)
        focus_note = f"\nFocus Area: {request.focus_area}" if request.focus_area else ""

        user_prompt = (
            f"## Project Overview\n{self.retriever.format_overview(effective_ctx)}{focus_note}\n"
            f"Maximum tasks to suggest: {request.max_tasks}\n\n"
            f"## Project Requirements\n{self.retriever.format_requirements(effective_ctx)}\n\n"
            f"## Existing Tasks\n{self.retriever.format_tasks(effective_ctx)}\n\n"
            f"## Team Discussions\n{self.retriever.format_discussions(effective_ctx.discussions, limit=15)}\n\n"
            f"## GitHub Activity\n{self.retriever.format_github(effective_ctx)}"
        )
        data = await self.llm.generate_json(GENERATE_TASKS_SYSTEM_PROMPT, user_prompt)
        raw_tasks = data.get("tasks", [])[: request.max_tasks]
        tasks = [
            SuggestedTask(
                title=str(item.get("title", "Untitled Task")),
                description=str(item.get("description", "")),
                role=_normalize_role(item.get("role")),
                priority=_normalize_priority(item.get("priority")),
                rationale=str(item.get("rationale", "")),
            )
            for item in raw_tasks
            if isinstance(item, dict)
        ]
        return TaskSuggestionResponse(
            project_id=request.project_id,
            tasks=tasks,
            provider=self.llm.provider_name,
        )

    async def analyze_progress(self, request: AnalyzeProgressRequest) -> ProgressAnalysis:
        """Evaluate project completion, active work, blockers, and next steps."""
        effective_ctx = self.memory.merge_context(request.project_id, "general", request.context)

        user_prompt = (
            f"## Project Overview\n{self.retriever.format_overview(effective_ctx)}\n\n"
            f"## Project Requirements\n{self.retriever.format_requirements(effective_ctx)}\n\n"
            f"## Existing Tasks\n{self.retriever.format_tasks(effective_ctx)}\n\n"
            f"## GitHub Activity\n{self.retriever.format_github(effective_ctx)}\n\n"
            f"## Team Discussions\n{self.retriever.format_discussions(effective_ctx.discussions, limit=15)}"
        )
        data = await self.llm.generate_json(ANALYZE_PROGRESS_SYSTEM_PROMPT, user_prompt)
        raw_pct = float(data.get("completion_percentage", 0.0))
        clamped_pct = max(0.0, min(100.0, raw_pct))

        return ProgressAnalysis(
            project_id=request.project_id,
            completion_percentage=clamped_pct,
            summary=str(data.get("summary", "")),
            completed_highlights=[str(x) for x in data.get("completed_highlights", [])],
            in_progress_items=[str(x) for x in data.get("in_progress_items", [])],
            blockers_and_risks=[str(x) for x in data.get("blockers_and_risks", [])],
            next_steps=[str(x) for x in data.get("next_steps", [])],
            provider=self.llm.provider_name,
        )

    async def explain_code_changes(
        self, request: ExplainCodeChangesRequest
    ) -> CodeChangeExplanation:
        """Explain GitHub commits, PRs, or diffs for the whole team and suggest improvements."""
        effective_ctx = self.memory.merge_context(request.project_id, "general", request.context)

        commits = request.commits or effective_ctx.github_activity.commits
        prs = request.pull_requests or effective_ctx.github_activity.pull_requests

        change_lines: list[str] = []
        for commit in commits:
            files = ", ".join(commit.files_changed) if commit.files_changed else "n/a"
            change_lines.append(
                f"- Commit {commit.sha[:7]} by {commit.author}: {commit.message} [files: {files}]"
            )
            if commit.diff_summary:
                change_lines.append(f"  Diff: {commit.diff_summary}")
        for pr in prs:
            files = ", ".join(pr.files_changed) if pr.files_changed else "n/a"
            change_lines.append(
                f"- PR #{pr.number} [{pr.state}] by {pr.author}: {pr.title} — {pr.description} [files: {files}]"
            )
            if pr.diff_summary:
                change_lines.append(f"  Diff: {pr.diff_summary}")
        if request.raw_diff:
            change_lines.append(f"\nRaw Diff:\n{request.raw_diff}")

        changes_block = "\n".join(change_lines) if change_lines else "No code changes provided."
        user_prompt = (
            f"## Project Overview\n{self.retriever.format_overview(effective_ctx)}\n\n"
            f"## GitHub Changes\n{changes_block}"
        )
        data = await self.llm.generate_json(EXPLAIN_CODE_SYSTEM_PROMPT, user_prompt)
        raw_impact = data.get("impact_by_role", {})
        impact = (
            {str(k): str(v) for k, v in raw_impact.items()}
            if isinstance(raw_impact, dict)
            else {}
        )
        return CodeChangeExplanation(
            summary=str(data.get("summary", "")),
            impact_by_role=impact,
            improvement_suggestions=[str(x) for x in data.get("improvement_suggestions", [])],
            potential_bugs_or_risks=[str(x) for x in data.get("potential_bugs_or_risks", [])],
            provider=self.llm.provider_name,
        )

    async def detect_missing_components(
        self, request: DetectMissingRequest
    ) -> MissingComponentsReport:
        """Identify missing requirements, unowned modules, or integration gaps."""
        effective_ctx = self.memory.merge_context(request.project_id, "general", request.context)

        user_prompt = (
            f"## Project Overview\n{self.retriever.format_overview(effective_ctx)}\n\n"
            f"## Project Requirements\n{self.retriever.format_requirements(effective_ctx)}\n\n"
            f"## Existing Tasks\n{self.retriever.format_tasks(effective_ctx)}\n\n"
            f"## GitHub Activity\n{self.retriever.format_github(effective_ctx)}\n\n"
            f"## Team Discussions\n{self.retriever.format_discussions(effective_ctx.discussions, limit=15)}"
        )
        data = await self.llm.generate_json(DETECT_MISSING_SYSTEM_PROMPT, user_prompt)
        raw_missing = data.get("missing_components", [])
        items = [
            MissingComponent(
                component=str(item.get("component", "Unspecified component")),
                category=_normalize_role(item.get("category")),
                severity=_normalize_priority(item.get("severity")),
                reason=str(item.get("reason", "")),
                recommended_action=str(item.get("recommended_action", "")),
            )
            for item in raw_missing
            if isinstance(item, dict)
        ]
        return MissingComponentsReport(
            project_id=request.project_id,
            summary=str(data.get("summary", "")),
            missing_components=items,
            provider=self.llm.provider_name,
        )

    @staticmethod
    def _build_followup_suggestions(role: TeamRole) -> list[str]:
        if role == "Frontend":
            return [
                "Which backend endpoints and JSON schemas are ready for integration?",
                "Are there any recent GitHub PRs that changed API responses?",
            ]
        if role == "Backend":
            return [
                "What data fields does the Frontend UI expect from this endpoint?",
                "What missing components or error handling should we prioritize next?",
            ]
        return [
            "Summarize our latest channel discussion and action items.",
            "Analyze current project progress and highlight blockers.",
        ]


# ---------------------------------------------------------------------------
# Reusable module-level functions for direct import by Person 2 (FastAPI)
# ---------------------------------------------------------------------------

_default_agent: TeamskiAgent | None = None


def get_agent() -> TeamskiAgent:
    """Return a shared singleton TeamskiAgent instance."""
    global _default_agent
    if _default_agent is None:
        _default_agent = TeamskiAgent()
    return _default_agent


async def generate_response(
    question: str,
    context: ProjectContext | None = None,
    *,
    project_id: str = "default-project",
    channel_id: str = "general",
    user_name: str = "Teammate",
    user_role: TeamRole = "General",
    save_to_memory: bool = True,
    agent: TeamskiAgent | None = None,
) -> ChatResponse:
    """Generate a shared-context AI response for a team member's question."""
    target = agent or get_agent()
    effective_project_id = context.project_id if context else project_id
    return await target.generate_response(
        ChatRequest(
            project_id=effective_project_id,
            channel_id=channel_id,
            user_name=user_name,
            user_role=user_role,
            question=question,
            context=context,
            save_to_memory=save_to_memory,
        )
    )


async def summarize_discussion(
    messages: list[ChatMessage] | None = None,
    context: ProjectContext | None = None,
    *,
    project_id: str = "default-project",
    channel_id: str = "general",
    agent: TeamskiAgent | None = None,
) -> DiscussionSummary:
    """Summarize channel messages into decisions, open questions, and action items."""
    target = agent or get_agent()
    effective_project_id = context.project_id if context else project_id
    return await target.summarize_discussion(
        SummarizeRequest(
            project_id=effective_project_id,
            channel_id=channel_id,
            messages=messages,
            context=context,
        )
    )


async def generate_tasks(
    context: ProjectContext | None = None,
    *,
    project_id: str = "default-project",
    focus_area: str | None = None,
    max_tasks: int = 6,
    agent: TeamskiAgent | None = None,
) -> TaskSuggestionResponse:
    """Suggest prioritized MVP tasks from requirements, discussions, and repo state."""
    target = agent or get_agent()
    effective_project_id = context.project_id if context else project_id
    return await target.generate_tasks(
        GenerateTasksRequest(
            project_id=effective_project_id,
            focus_area=focus_area,
            max_tasks=max_tasks,
            context=context,
        )
    )


async def analyze_progress(
    context: ProjectContext | None = None,
    *,
    project_id: str = "default-project",
    agent: TeamskiAgent | None = None,
) -> ProgressAnalysis:
    """Analyze overall project progress, blockers, and next recommended steps."""
    target = agent or get_agent()
    effective_project_id = context.project_id if context else project_id
    return await target.analyze_progress(
        AnalyzeProgressRequest(
            project_id=effective_project_id,
            context=context,
        )
    )


async def explain_code_changes(
    commits: list[GitHubCommit] | None = None,
    pull_requests: list[GitHubPullRequest] | None = None,
    raw_diff: str = "",
    context: ProjectContext | None = None,
    *,
    project_id: str = "default-project",
    agent: TeamskiAgent | None = None,
) -> CodeChangeExplanation:
    """Explain GitHub code changes across team roles and suggest improvements."""
    target = agent or get_agent()
    effective_project_id = context.project_id if context else project_id
    return await target.explain_code_changes(
        ExplainCodeChangesRequest(
            project_id=effective_project_id,
            commits=commits or [],
            pull_requests=pull_requests or [],
            raw_diff=raw_diff,
            context=context,
        )
    )


async def detect_missing_components(
    context: ProjectContext | None = None,
    *,
    project_id: str = "default-project",
    agent: TeamskiAgent | None = None,
) -> MissingComponentsReport:
    """Identify missing requirements, unowned tasks, and integration gaps."""
    target = agent or get_agent()
    effective_project_id = context.project_id if context else project_id
    return await target.detect_missing_components(
        DetectMissingRequest(
            project_id=effective_project_id,
            context=context,
        )
    )
