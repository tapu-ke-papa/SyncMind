"""Base interface and JSON parsing helpers for LLM providers."""

from abc import ABC, abstractmethod
import json
import re
from typing import Any


def extract_json_object(raw_text: str) -> dict[str, Any]:
    """Parse a JSON object from LLM output, stripping markdown fences if present."""
    cleaned = raw_text.strip()
    fence_match = re.search(r"```(?:json)?\s*(\{.*\})\s*```", cleaned, flags=re.DOTALL)
    if fence_match:
        cleaned = fence_match.group(1).strip()
    else:
        start = cleaned.find("{")
        end = cleaned.rfind("}")
        if start != -1 and end != -1 and end > start:
            cleaned = cleaned[start : end + 1]
    parsed = json.loads(cleaned)
    if not isinstance(parsed, dict):
        raise ValueError("Expected a JSON object from LLM response.")
    return parsed


class LLMProvider(ABC):
    """Abstract base class for pluggable LLM providers."""

    provider_name: str = "base"

    @abstractmethod
    async def generate_text(
        self,
        system_prompt: str,
        user_prompt: str,
        *,
        temperature: float = 0.3,
    ) -> str:
        """Generate a plain-text / markdown response."""

    async def generate_json(
        self,
        system_prompt: str,
        user_prompt: str,
        *,
        temperature: float = 0.2,
    ) -> dict[str, Any]:
        """Generate and parse a JSON object response."""
        json_instruction = (
            f"{system_prompt}\n\n"
            "CRITICAL: Respond ONLY with a valid JSON object matching the requested schema. "
            "Do not include commentary outside the JSON object."
        )
        raw = await self.generate_text(json_instruction, user_prompt, temperature=temperature)
        return extract_json_object(raw)
