"""Google Gemini LLM provider using the google-genai SDK."""

import asyncio
from typing import Any

from teamski_ai.llm.base import LLMProvider, extract_json_object


class GeminiLLMProvider(LLMProvider):
    """LLM provider backed by Google Gemini API."""

    provider_name = "gemini"

    def __init__(self, api_key: str, model: str = "gemini-2.5-flash") -> None:
        if not api_key or api_key == "your_gemini_api_key_here":
            raise ValueError("A valid GEMINI_API_KEY is required for GeminiLLMProvider.")
        from google import genai
        from google.genai import types

        self._client = genai.Client(api_key=api_key)
        self._types = types
        self.model = model

    async def generate_text(
        self,
        system_prompt: str,
        user_prompt: str,
        *,
        temperature: float = 0.3,
    ) -> str:
        config = self._types.GenerateContentConfig(
            system_instruction=system_prompt,
            temperature=temperature,
        )
        response = await asyncio.to_thread(
            self._client.models.generate_content,
            model=self.model,
            contents=user_prompt,
            config=config,
        )
        return (response.text or "").strip()

    async def generate_json(
        self,
        system_prompt: str,
        user_prompt: str,
        *,
        temperature: float = 0.2,
    ) -> dict[str, Any]:
        config = self._types.GenerateContentConfig(
            system_instruction=system_prompt,
            temperature=temperature,
            response_mime_type="application/json",
        )
        response = await asyncio.to_thread(
            self._client.models.generate_content,
            model=self.model,
            contents=user_prompt,
            config=config,
        )
        return extract_json_object(response.text or "{}")
