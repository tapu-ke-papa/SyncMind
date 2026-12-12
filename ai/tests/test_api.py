"""Integration tests for FastAPI endpoints in teamski_ai.api."""

from fastapi.testclient import TestClient

from teamski_ai.api.main import app
from teamski_ai.api.router import get_agent
from teamski_ai.agent import TeamskiAgent
from teamski_ai.llm.mock import MockLLMProvider


def _override_agent() -> TeamskiAgent:
    return TeamskiAgent(llm_provider=MockLLMProvider())


def test_fastapi_ai_endpoints() -> None:
    shared_agent = _override_agent()
    app.dependency_overrides[get_agent] = lambda: shared_agent

    try:
        client = TestClient(app)

        health = client.get("/ai/health")
        assert health.status_code == 200
        assert health.json()["status"] == "ok"

        ctx_payload = {
            "project_id": "hack-2026",
            "project_name": "Teamski",
            "description": "AI-powered hackathon collaboration platform.",
            "architecture_notes": "React UI + FastAPI + PostgreSQL + AI Agent",
            "requirements": [
                "Shared AI chat per channel",
                "GitHub repository review",
                "Automatic missing component detection",
            ],
            "tasks": [
                {
                    "title": "Build backend auth API",
                    "description": "JWT login and signup endpoints",
                    "status": "done",
                    "priority": "high",
                    "role": "Backend",
                }
            ],
            "discussions": [
                {
                    "channel_id": "general",
                    "author": "Dev1",
                    "role": "Backend",
                    "content": "Auth endpoints /auth/login and /auth/register are live.",
                }
            ],
        }

        upsert = client.post("/ai/context", json=ctx_payload)
        assert upsert.status_code == 200

        fetched = client.get("/ai/context/hack-2026")
        assert fetched.status_code == 200
        assert fetched.json()["project_name"] == "Teamski"

        chat = client.post(
            "/ai/chat",
            json={
                "project_id": "hack-2026",
                "channel_id": "general",
                "user_name": "FrontendDev",
                "user_role": "Frontend",
                "question": "Which auth endpoints are live?",
            },
        )
        assert chat.status_code == 200
        assert chat.json()["citations"]

        summarize = client.post(
            "/ai/summarize",
            json={"project_id": "hack-2026", "channel_id": "general"},
        )
        assert summarize.status_code == 200
        assert summarize.json()["summary"]

        tasks = client.post(
            "/ai/tasks/generate",
            json={"project_id": "hack-2026", "max_tasks": 3},
        )
        assert tasks.status_code == 200
        assert len(tasks.json()["tasks"]) > 0

        progress = client.post("/ai/progress", json={"project_id": "hack-2026"})
        assert progress.status_code == 200
        assert "completion_percentage" in progress.json()

        explain = client.post(
            "/ai/github/explain",
            json={
                "project_id": "hack-2026",
                "raw_diff": "+ @router.post('/auth/login')\n+ def login(): ...",
            },
        )
        assert explain.status_code == 200
        assert explain.json()["summary"]

        gaps = client.post("/ai/gaps", json={"project_id": "hack-2026"})
        assert gaps.status_code == 200
        assert len(gaps.json()["missing_components"]) > 0
    finally:
        app.dependency_overrides.clear()
