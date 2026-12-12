"""Pydantic data contracts shared between Person 2 (Backend) and Person 3 (AI)."""

from datetime import datetime, timezone
from typing import Literal

from pydantic import BaseModel, Field


TeamRole = Literal["Frontend", "Backend", "AI/ML", "Database", "Integration/Testing", "General"]
TaskStatus = Literal["todo", "in_progress", "review", "done", "blocked"]
PriorityLevel = Literal["high", "medium", "low"]


class ChatMessage(BaseModel):
    """A single message in a shared team channel."""

    id: str | None = None
    channel_id: str = "general"
    author: str
    role: TeamRole = "General"
    content: str
    is_ai: bool = False
    timestamp: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class TaskItem(BaseModel):
    """A project task tracked by the hackathon team."""

    id: str | None = None
    title: str
    description: str = ""
    status: TaskStatus = "todo"
    priority: PriorityLevel = "medium"
    assignee: str | None = None
    role: TeamRole = "General"


class GitHubCommit(BaseModel):
    """Summary of a commit fetched from GitHub by Person 2."""

    sha: str
    message: str
    author: str
    timestamp: datetime | None = None
    files_changed: list[str] = Field(default_factory=list)
    diff_summary: str = ""


class GitHubPullRequest(BaseModel):
    """Summary of a pull request fetched from GitHub."""

    number: int
    title: str
    author: str
    state: Literal["open", "closed", "merged"] = "open"
    description: str = ""
    files_changed: list[str] = Field(default_factory=list)
    diff_summary: str = ""


class GitHubIssue(BaseModel):
    """Summary of a GitHub issue."""

    number: int
    title: str
    state: Literal["open", "closed"] = "open"
    labels: list[str] = Field(default_factory=list)
    body: str = ""


class GitHubActivity(BaseModel):
    """Aggregated GitHub repository activity for a project."""

    repo_name: str = ""
    commits: list[GitHubCommit] = Field(default_factory=list)
    pull_requests: list[GitHubPullRequest] = Field(default_factory=list)
    issues: list[GitHubIssue] = Field(default_factory=list)


class ProjectContext(BaseModel):
    """Complete shared project context passed from Person 2's DB or local store."""

    project_id: str = "default-project"
    project_name: str = "Teamski Project"
    description: str = ""
    requirements: list[str] = Field(default_factory=list)
    architecture_notes: str = ""
    discussions: list[ChatMessage] = Field(default_factory=list)
    tasks: list[TaskItem] = Field(default_factory=list)
    github_activity: GitHubActivity = Field(default_factory=GitHubActivity)


# ---------------------------------------------------------------------------
# AI Input Request Models
# ---------------------------------------------------------------------------


class ChatRequest(BaseModel):
    """Request payload for context-aware team AI chat."""

    project_id: str = "default-project"
    channel_id: str = "general"
    user_name: str = "Teammate"
    user_role: TeamRole = "General"
    question: str
    context: ProjectContext | None = None
    save_to_memory: bool = True


class SummarizeRequest(BaseModel):
    """Request payload for summarizing team discussions."""

    project_id: str = "default-project"
    channel_id: str = "general"
    messages: list[ChatMessage] | None = None
    context: ProjectContext | None = None


class GenerateTasksRequest(BaseModel):
    """Request payload for generating task suggestions."""

    project_id: str = "default-project"
    focus_area: str | None = None
    max_tasks: int = Field(default=6, ge=1, le=20)
    context: ProjectContext | None = None


class AnalyzeProgressRequest(BaseModel):
    """Request payload for progress analysis."""

    project_id: str = "default-project"
    context: ProjectContext | None = None


class ExplainCodeChangesRequest(BaseModel):
    """Request payload for GitHub diff/commit explanation and code review."""

    project_id: str = "default-project"
    commits: list[GitHubCommit] = Field(default_factory=list)
    pull_requests: list[GitHubPullRequest] = Field(default_factory=list)
    raw_diff: str = ""
    context: ProjectContext | None = None


class DetectMissingRequest(BaseModel):
    """Request payload for identifying missing project components/requirements."""

    project_id: str = "default-project"
    context: ProjectContext | None = None


# ---------------------------------------------------------------------------
# AI Output Response Models
# ---------------------------------------------------------------------------


class ContextCitation(BaseModel):
    """A source snippet retrieved from project context to ground an answer."""

    source_type: str
    snippet: str
    score: float = 0.0


class ChatResponse(BaseModel):
    """Response from the shared AI assistant."""

    answer: str
    project_id: str
    channel_id: str
    provider: str
    citations: list[ContextCitation] = Field(default_factory=list)
    suggested_followups: list[str] = Field(default_factory=list)


class DiscussionSummary(BaseModel):
    """Structured summary of team channel discussions."""

    summary: str
    key_decisions: list[str] = Field(default_factory=list)
    open_questions: list[str] = Field(default_factory=list)
    action_items: list[str] = Field(default_factory=list)
    provider: str = "mock"


class SuggestedTask(BaseModel):
    """An AI-suggested task derived from requirements, gaps, and discussions."""

    title: str
    description: str
    role: TeamRole = "General"
    priority: PriorityLevel = "medium"
    rationale: str = ""


class TaskSuggestionResponse(BaseModel):
    """Response containing suggested tasks."""

    project_id: str
    tasks: list[SuggestedTask] = Field(default_factory=list)
    provider: str = "mock"


class ProgressAnalysis(BaseModel):
    """Structured analysis of project progress and blockers."""

    project_id: str
    completion_percentage: float = Field(ge=0.0, le=100.0)
    summary: str
    completed_highlights: list[str] = Field(default_factory=list)
    in_progress_items: list[str] = Field(default_factory=list)
    blockers_and_risks: list[str] = Field(default_factory=list)
    next_steps: list[str] = Field(default_factory=list)
    provider: str = "mock"


class CodeChangeExplanation(BaseModel):
    """Explanation and review suggestions for GitHub commits/PRs/diffs."""

    summary: str
    impact_by_role: dict[str, str] = Field(default_factory=dict)
    improvement_suggestions: list[str] = Field(default_factory=list)
    potential_bugs_or_risks: list[str] = Field(default_factory=list)
    provider: str = "mock"


class MissingComponent(BaseModel):
    """A missing requirement, component, or integration gap detected by the AI."""

    component: str
    category: TeamRole = "General"
    severity: PriorityLevel = "medium"
    reason: str
    recommended_action: str


class MissingComponentsReport(BaseModel):
    """Report of missing project requirements and components."""

    project_id: str
    summary: str
    missing_components: list[MissingComponent] = Field(default_factory=list)
    provider: str = "mock"
