# SyncMind Backend

Backend service for **SyncMind – AI-powered collaboration for hackathon teams**, built with Python, FastAPI, PostgreSQL, and SQLAlchemy.

## Project Structure

```text
backend/
  app/
    main.py
    core/
      config.py
      database.py
    routers/
    models/
    schemas/
    services/
    dependencies/
  tests/
  requirements.txt
  .env.example
  .gitignore
  README.md
```

## Setup & Running Locally

1. **Navigate to the backend directory:**
   ```powershell
   cd backend
   ```

2. **Activate the virtual environment:**
   ```powershell
   .\venv\Scripts\Activate.ps1
   ```

3. **Create your environment file from `.env.example`:**
   ```powershell
   Copy-Item .env.example .env
   ```
   Update `.env` with your `SECRET_KEY` and local PostgreSQL `DATABASE_URL`.

4. **Test the database connection (requires a running PostgreSQL server):**
   ```powershell
   python -m app.core.database
   ```

5. **Run the development server:**
   ```powershell
   uvicorn app.main:app --reload
   ```

6. **Run tests:**
   ```powershell
   pytest -v
   ```

## Available Endpoints

- `GET /` → `{"message": "SyncMind Backend Running"}`
- `GET /health` → `{"status": "healthy"}`
- `GET /health/db` → Verifies PostgreSQL connectivity (`200` when connected, `503` when disconnected/unconfigured)
- `POST /auth/register` → Register a new user (`201 Created`, `409 Conflict` on duplicate email/username)
- `POST /auth/login` → Authenticate with email and password and receive a JWT access token
- `GET /auth/me` → Return the authenticated user's public profile (`Authorization: Bearer <token>`)
- `POST /teams/` → Create a new team with the authenticated user as `owner`
- `GET /teams/` → List teams the authenticated user belongs to with their role
- `GET /teams/{team_id}` → Get team details and member list (team members only)
- `POST /teams/{team_id}/members` → Add an existing user by email as `member` (team owner only)
- `DELETE /teams/{team_id}/members/{user_id}` → Remove a member from the team (team owner only; sole owner cannot remove themselves)
- `POST /projects/` → Create a project inside a team (team members only)
- `GET /projects/` → List projects across the user's teams (supports optional `team_id` filter)
- `GET /projects/{project_id}` → Get project details and team metadata (team members only)
- `PUT /projects/{project_id}` → Update project details (team owner only)
- `DELETE /projects/{project_id}` → Delete a project (`204 No Content`, team owner only)
- `POST /projects/{project_id}/messages` → Post a message in a project (team members only)
- `GET /projects/{project_id}/messages` → List project messages oldest-first with `limit` and `offset` pagination (team members only)
- `GET /projects/{project_id}/messages/{message_id}` → Get a specific project message (team members only)
- `DELETE /projects/{project_id}/messages/{message_id}` → Delete a message (`204 No Content`, message author or team owner only)
- `POST /projects/{project_id}/tasks` → Create a task in a project (team members only; assignee must be in the team)
- `GET /projects/{project_id}/tasks` → List project tasks with optional `status` and `assigned_to` filters (team members only)
- `GET /projects/{project_id}/tasks/{task_id}` → Get task details (team members only)
- `PUT /projects/{project_id}/tasks/{task_id}` → Partially update a task (team owner or task creator only)
- `DELETE /projects/{project_id}/tasks/{task_id}` → Delete a task (`204 No Content`, team owner or task creator only)
- `GET /projects/{project_id}/github` → Fetch public GitHub repository metadata for the project's linked `github_repo_url` (team members only)
- `GET /ai/health` → Probe the configured external AI service (`GET {AI_SERVICE_URL}/ai/health`) (`200` healthy, `503` unconfigured/unreachable, `504` timeout, `502` invalid/error upstream response; requires authentication)
- `POST /projects/{project_id}/ai/chat` → Send a project-scoped question (`question`, `channel_id`, `save_to_memory`) to Person 3's AI service (`POST /ai/chat`) with project discussions, tasks, and GitHub repo context (team members only)

### External AI Service Setup

Person 3's AI service runs separately on port `8001`. From the `ai/` directory:

```powershell
uvicorn teamski_ai.api.main:app --port 8001
```

Configure these variables in `backend/.env`:

```env
AI_SERVICE_URL=http://localhost:8001
AI_SERVICE_TIMEOUT_SECONDS=10.0
```

Leave `AI_SERVICE_URL` empty to mark the service unconfigured (`GET /ai/health` returns `status: "unconfigured"` with HTTP `503`).

### Example `POST /projects/{project_id}/ai/chat` Request & Response

Request:
```json
{
  "question": "Which backend endpoints are available?",
  "channel_id": "general",
  "save_to_memory": true
}
```

Response:
```json
{
  "answer": "AI reply text...",
  "project_id": "proj-1",
  "channel_id": "general",
  "provider": "gemini",
  "citations": [],
  "suggested_followups": []
}
```

### Example `GET /projects/{project_id}/github` Response

```json
{
  "name": "fastapi",
  "full_name": "fastapi/fastapi",
  "description": "FastAPI framework, high performance, easy to learn",
  "html_url": "https://github.com/fastapi/fastapi",
  "default_branch": "master",
  "visibility": "public",
  "stars_count": 82000,
  "open_issues_count": 42,
  "updated_at": "2026-12-12T10:00:00Z"
}
```
