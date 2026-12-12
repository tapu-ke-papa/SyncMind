# Teamski AI Module (Person 3 – AI / ML Developer)

The intelligence module for **Teamski**, an AI-powered collaboration platform for hackathon teams.

This module implements:
- **Shared-context AI Assistant** (`generate_response`) — answers questions across team roles (Frontend, Backend, AI/ML, Database, Integration/Testing) using shared project context and channel conversation memory.
- **RAG Context Retrieval** (`ContextRetriever`) — indexes project description, architecture notes, requirements, team discussions, existing tasks, and GitHub commits/PRs/issues, retrieving the most relevant snippets via BM25/TF-IDF scoring.
- **Discussion Summarization** (`summarize_discussion`) — extracts summary, key decisions, open questions, and action items.
- **Automatic Task Suggestions** (`generate_tasks`) — proposes prioritized MVP tasks mapped to team roles without duplicating existing work.
- **Progress Analysis** (`analyze_progress`) — estimates completion percentage, highlights completed/active items, flags blockers, and recommends next steps.
- **GitHub Code Change Explanation** (`explain_code_changes`) — translates commits, PRs, and diffs into per-role impact notes and code review suggestions.
- **Missing Component Detection** (`detect_missing_components`) — audits requirements against current tasks and repo activity to catch gaps early.

---

## Project Structure

```text
teamski-ai/
├── .env.example
├── .gitignore
├── pyproject.toml
├── requirements.txt
├── demo.py
├── teamski_ai/
│   ├── __init__.py          # Top-level exports for Person 2 direct Python integration
│   ├── config.py            # Environment settings (Gemini, OpenAI, Ollama, Mock)
│   ├── schemas.py           # Pydantic v2 contracts shared with Backend & Frontend
│   ├── prompts.py           # System prompts for every AI workflow
│   ├── agent.py             # TeamskiAgent + reusable functions
│   ├── context/
│   │   ├── memory.py        # Shared multi-user channel memory store
│   │   └── retriever.py     # Shared project context chunking & BM25 retrieval
│   ├── llm/
│   │   ├── base.py          # LLMProvider interface & JSON parsing helper
│   │   ├── gemini.py        # Google Gemini provider (google-genai)
│   │   ├── openai_provider.py # OpenAI / OpenAI-compatible provider
│   │   ├── ollama.py        # Local Ollama provider
│   │   ├── mock.py          # Context-aware offline fallback provider
│   │   └── factory.py       # Provider selector with safe fallback
│   └── api/
│       ├── router.py        # FastAPI APIRouter (/ai/*) for Person 2 to mount
│       └── main.py          # Standalone FastAPI server (port 8001)
└── tests/
    ├── test_context.py
    ├── test_agent.py
    └── test_api.py
```

---

## Quick Start (Local)

1. **Activate virtual environment & install dependencies**
   ```powershell
   python -m venv .venv
   .\.venv\Scripts\Activate.ps1
   pip install -r requirements.txt
   ```

2. **Configure environment variables**
   ```powershell
   Copy-Item .env.example .env
   ```
   Edit `.env` and set `TEAMSKI_LLM_PROVIDER` (`gemini`, `openai`, `ollama`, or `mock`) and your API key (e.g., `GEMINI_API_KEY`).  
   > If no API key is configured yet, the module automatically falls back to the offline `MockLLMProvider` so development, integration, and tests still work immediately.

3. **Run unit & API tests**
   ```powershell
   pytest -v
   ```

4. **Run the local end-to-end demo**
   ```powershell
   python demo.py
   ```

5. **Run the standalone FastAPI AI server (optional)**
   ```powershell
   uvicorn teamski_ai.api.main:app --reload --port 8001
   ```
   Open interactive Swagger docs at `http://localhost:8001/docs`.

---

## Integration Guide for Person 2 (Backend)

Person 2 can integrate this module in **either** of two ways:

### Option A: Direct Python import inside Person 2's FastAPI app
Mount the AI router directly:
```python
from fastapi import FastAPI
from teamski_ai import ai_router

app = FastAPI()
app.include_router(ai_router)
```
Or call the reusable async functions directly from Backend route handlers:
```python
from teamski_ai import (
    ProjectContext,
    generate_response,
    summarize_discussion,
    generate_tasks,
    analyze_progress,
    explain_code_changes,
    detect_missing_components,
)

reply = await generate_response(
    question="Which API endpoints are available?",
    context=project_context,
    user_name="Maya",
    user_role="Frontend",
)
```

### Option B: HTTP Microservice
Run `uvicorn teamski_ai.api.main:app --port 8001` and call:
- `GET /ai/health`
- `POST /ai/context` / `GET /ai/context/{project_id}`
- `POST /ai/chat`
- `POST /ai/summarize`
- `POST /ai/tasks/generate`
- `POST /ai/progress`
- `POST /ai/github/explain`
- `POST /ai/gaps`

---

## Pushing to GitHub (`feature/ai-agent` branch)

This repo is already initialized on the `feature/ai-agent` branch. To push to your team's GitHub repository:

```powershell
git remote add origin https://github.com/<your-org-or-username>/<your-teamski-repo>.git
git push -u origin feature/ai-agent
```
