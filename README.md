# SyncMind (Teamski) – AI-Powered Collaboration for Hackathon Teams

A shared AI assistant and collaboration platform for hackathon teams across **Frontend**, **Backend**, and **AI/ML**.

## Repository Structure

```text
SyncMind/
├── frontend/    # Person 1 – React UI & dashboard
├── backend/     # Person 2 – FastAPI, PostgreSQL & GitHub API (port 8000)
├── ai/          # Person 3 – Shared-context AI Agent, RAG & LLM workflows (port 8001)
└── run_dev.ps1  # Start both AI and Backend services locally on Windows
```

## Running Backend + AI Integration Locally

1. **Start the AI service (port 8001)**
   ```powershell
   cd ai
   python -m venv .venv
   .\.venv\Scripts\Activate.ps1
   pip install -r requirements.txt
   Copy-Item .env.example .env
   uvicorn teamski_ai.api.main:app --reload --port 8001
   ```

2. **Start the Backend service (port 8000)**
   ```powershell
   cd backend
   python -m venv .venv
   .\.venv\Scripts\Activate.ps1
   pip install -r requirements.txt
   Copy-Item .env.example .env
   uvicorn app.main:app --reload --port 8000
   ```
   > By default, `backend/.env.example` sets `AI_SERVICE_URL=http://localhost:8001`. For live Gemini/OpenAI responses, consider setting `AI_SERVICE_TIMEOUT_SECONDS=30.0` in `backend/.env`.

   Or run both at once on Windows:
   ```powershell
   .\run_dev.ps1
   ```

## Integrated Backend ↔ AI Endpoints

All project-scoped AI routes require authentication and project team membership:
- `GET /ai/health` → AI service health (`GET http://localhost:8001/ai/health`)
- `GET /projects/{project_id}/github/activity` → GitHub commits, PRs, and issues
- `POST /projects/{project_id}/ai/context` → sync project context + GitHub activity into AI memory
- `POST /projects/{project_id}/ai/chat` → context-aware team AI assistant
- `POST /projects/{project_id}/ai/summarize` → summarize channel discussions
- `POST /projects/{project_id}/ai/tasks/generate` → generate MVP tasks (supports `auto_create: true` to save into PostgreSQL)
- `POST /projects/{project_id}/ai/progress` → project progress & blocker analysis
- `POST /projects/{project_id}/ai/github/explain` → explain GitHub commits/PRs/diffs per team role
- `POST /projects/{project_id}/ai/gaps` → detect missing requirements and integration gaps
