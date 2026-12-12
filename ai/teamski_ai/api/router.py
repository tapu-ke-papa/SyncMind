"""FastAPI router exposing Teamski AI intelligence endpoints for Person 2."""

from fastapi import APIRouter, Depends, HTTPException

from teamski_ai.agent import TeamskiAgent, get_agent
from teamski_ai.schemas import (
    AnalyzeProgressRequest,
    ChatRequest,
    ChatResponse,
    CodeChangeExplanation,
    DetectMissingRequest,
    DiscussionSummary,
    ExplainCodeChangesRequest,
    GenerateTasksRequest,
    MissingComponentsReport,
    ProgressAnalysis,
    ProjectContext,
    SummarizeRequest,
    TaskSuggestionResponse,
)

router = APIRouter(prefix="/ai", tags=["Teamski AI"])


@router.get("/health")
async def ai_health(agent: TeamskiAgent = Depends(get_agent)) -> dict[str, str]:
    """Check AI module readiness and active LLM provider."""
    return {"status": "ok", "provider": agent.llm.provider_name}


@router.post("/context", response_model=ProjectContext)
async def upsert_project_context(
    context: ProjectContext,
    agent: TeamskiAgent = Depends(get_agent),
) -> ProjectContext:
    """Store or refresh shared project context synced from Backend/DB/GitHub."""
    agent.set_project_context(context)
    return context


@router.get("/context/{project_id}", response_model=ProjectContext)
async def fetch_project_context(
    project_id: str,
    agent: TeamskiAgent = Depends(get_agent),
) -> ProjectContext:
    """Retrieve currently stored shared project context."""
    ctx = agent.get_project_context(project_id)
    if ctx is None:
        raise HTTPException(status_code=404, detail=f"Project '{project_id}' not found in AI memory.")
    return ctx


@router.post("/chat", response_model=ChatResponse)
async def ai_chat(
    request: ChatRequest,
    agent: TeamskiAgent = Depends(get_agent),
) -> ChatResponse:
    """Shared-context Q&A endpoint for team channels."""
    return await agent.generate_response(request)


@router.post("/summarize", response_model=DiscussionSummary)
async def ai_summarize_discussion(
    request: SummarizeRequest,
    agent: TeamskiAgent = Depends(get_agent),
) -> DiscussionSummary:
    """Summarize channel discussions into decisions, questions, and action items."""
    return await agent.summarize_discussion(request)


@router.post("/tasks/generate", response_model=TaskSuggestionResponse)
async def ai_generate_tasks(
    request: GenerateTasksRequest,
    agent: TeamskiAgent = Depends(get_agent),
) -> TaskSuggestionResponse:
    """Generate role-aware MVP task suggestions from project context."""
    return await agent.generate_tasks(request)


@router.post("/progress", response_model=ProgressAnalysis)
async def ai_analyze_progress(
    request: AnalyzeProgressRequest,
    agent: TeamskiAgent = Depends(get_agent),
) -> ProgressAnalysis:
    """Analyze overall hackathon project progress, risks, and next steps."""
    return await agent.analyze_progress(request)


@router.post("/github/explain", response_model=CodeChangeExplanation)
async def ai_explain_code_changes(
    request: ExplainCodeChangesRequest,
    agent: TeamskiAgent = Depends(get_agent),
) -> CodeChangeExplanation:
    """Explain GitHub commits/PRs/diffs across team roles and suggest improvements."""
    return await agent.explain_code_changes(request)


@router.post("/gaps", response_model=MissingComponentsReport)
async def ai_detect_missing_components(
    request: DetectMissingRequest,
    agent: TeamskiAgent = Depends(get_agent),
) -> MissingComponentsReport:
    """Detect missing components, unaddressed requirements, and integration gaps."""
    return await agent.detect_missing_components(request)
