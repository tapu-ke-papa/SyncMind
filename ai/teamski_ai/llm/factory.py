"""Factory for instantiating the configured LLM provider."""

import logging

from teamski_ai.config import Settings, get_settings
from teamski_ai.llm.base import LLMProvider
from teamski_ai.llm.gemini import GeminiLLMProvider
from teamski_ai.llm.mock import MockLLMProvider
from teamski_ai.llm.ollama import OllamaLLMProvider
from teamski_ai.llm.openai_provider import OpenAILLMProvider

logger = logging.getLogger(__name__)


def create_llm_provider(
    settings: Settings | None = None,
    *,
    allow_mock_fallback: bool = True,
) -> LLMProvider:
    """Create the configured LLMProvider, falling back to MockLLMProvider if no key is set."""
    cfg = settings or get_settings()
    provider = cfg.teamski_llm_provider.lower()

    if provider == "mock":
        return MockLLMProvider()

    if provider == "gemini":
        if cfg.gemini_api_key and cfg.gemini_api_key != "your_gemini_api_key_here":
            return GeminiLLMProvider(api_key=cfg.gemini_api_key, model=cfg.gemini_model)
        if allow_mock_fallback:
            logger.warning("GEMINI_API_KEY not configured; falling back to MockLLMProvider.")
            return MockLLMProvider()
        raise ValueError("GEMINI_API_KEY is missing.")

    if provider == "openai":
        if cfg.openai_api_key and cfg.openai_api_key != "your_openai_api_key_here":
            return OpenAILLMProvider(
                api_key=cfg.openai_api_key,
                model=cfg.openai_model,
                base_url=cfg.openai_base_url,
            )
        if allow_mock_fallback:
            logger.warning("OPENAI_API_KEY not configured; falling back to MockLLMProvider.")
            return MockLLMProvider()
        raise ValueError("OPENAI_API_KEY is missing.")

    if provider == "ollama":
        return OllamaLLMProvider(base_url=cfg.ollama_base_url, model=cfg.ollama_model)

    raise ValueError(f"Unsupported LLM provider: {cfg.teamski_llm_provider}")
