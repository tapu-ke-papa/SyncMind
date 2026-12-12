"""Configuration settings for the Teamski AI module."""

from functools import lru_cache
from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime settings loaded from environment variables or .env file."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    teamski_llm_provider: Literal["gemini", "openai", "ollama", "mock"] = "gemini"

    # Google Gemini
    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.5-flash"

    # OpenAI / OpenAI-compatible (OpenAI, Groq, Together, etc.)
    openai_api_key: str = ""
    openai_base_url: str = "https://api.openai.com/v1"
    openai_model: str = "gpt-4o-mini"

    # Local Ollama
    ollama_base_url: str = "http://localhost:11434"
    ollama_model: str = "llama3.2"

    # Optional Person 2 backend integration URL
    backend_base_url: str = "http://localhost:8000"

    # Standalone AI service host/port
    ai_service_host: str = "0.0.0.0"
    ai_service_port: int = 8001

    # Shared context retrieval & memory limits
    retrieval_top_k: int = 8
    max_history_messages: int = 20


@lru_cache
def get_settings() -> Settings:
    """Return cached application settings."""
    return Settings()
