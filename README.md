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

## Deploying a Hackathon Demo

The deployment setup uses Vercel for the React frontend and a Render Blueprint for
the FastAPI backend, AI service, and PostgreSQL database.

1. In Vercel, import this repository and set **Root Directory** to `frontend`.
   The build command and SPA route rewrites are configured in `frontend/vercel.json`.
2. Deploy the frontend once to obtain its `*.vercel.app` URL.
3. In Render, create a new Blueprint from this repository's `render.yaml`. When
   prompted for `CORS_ORIGINS`, enter the Vercel origin (for example,
   `https://your-team-project.vercel.app`).
4. In Vercel, set `VITE_API_BASE_URL` to the public URL of the `teamski-backend`
   Render service, then redeploy the frontend.
5. The AI service uses the offline mock provider by default. To enable live
   responses, configure an LLM provider and its API key in the Render dashboard.

The Blueprint uses Render's free plans for a demo. Free web services can sleep
when idle, and the free PostgreSQL database expires after 30 days; upgrade the
database plan before relying on it for persistent project data.
