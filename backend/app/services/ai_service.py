"""Reusable asynchronous HTTP client and health-check helpers for the AI service."""

from typing import Any
from urllib.parse import urlparse

import httpx
from fastapi import HTTPException, status

from app.core.config import settings
from app.schemas.ai import AIHealthResponse, AIServiceStatus


def _get_configured_ai_url() -> str | None:
    """Return the normalized AI_SERVICE_URL if configured, else None."""
    if not settings.AI_SERVICE_URL:
        return None
    stripped = settings.AI_SERVICE_URL.strip().rstrip("/")
    return stripped if stripped else None


def _is_valid_http_url(url: str) -> bool:
    """Validate that a configured URL has an http/https scheme and host."""
    parsed = urlparse(url)
    return parsed.scheme in {"http", "https"} and bool(parsed.netloc)


def create_ai_http_client(base_url: str | None = None) -> httpx.AsyncClient:
    """Create an async httpx client configured for the external AI service."""
    target_url = (base_url or _get_configured_ai_url() or "").strip().rstrip("/")
    if not target_url:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="AI service URL is not configured.",
        )
    if not _is_valid_http_url(target_url):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Configured AI_SERVICE_URL is invalid.",
        )

    return httpx.AsyncClient(
        base_url=target_url,
        timeout=httpx.Timeout(settings.AI_SERVICE_TIMEOUT_SECONDS),
        headers={"Accept": "application/json"},
    )


async def request_ai_service(
    method: str,
    path: str = "",
    **kwargs: Any,
) -> dict[str, Any] | list[Any] | None:
    """
    Send an asynchronous HTTP request to the configured AI service.

    Handles connection errors, timeouts, unsuccessful HTTP responses, and invalid JSON.
    """
    try:
        async with create_ai_http_client() as client:
            response = await client.request(method, path, **kwargs)
    except httpx.TimeoutException as exc:
        raise HTTPException(
            status_code=status.HTTP_504_GATEWAY_TIMEOUT,
            detail="AI service request timed out.",
        ) from exc
    except httpx.RequestError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="AI service is unreachable.",
        ) from exc

    if response.status_code >= 400:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"AI service returned an error (HTTP {response.status_code}).",
        )

    if not response.content:
        return None

    try:
        payload = response.json()
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="AI service returned an invalid JSON response.",
        ) from exc

    if not isinstance(payload, (dict, list)):
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="AI service returned an unexpected JSON response format.",
        )
    return payload


async def check_ai_service_health() -> tuple[int, AIHealthResponse]:
    """
    Probe Person 3's AI service at `GET {AI_SERVICE_URL}/ai/health`.

    Returns `(http_status_code, AIHealthResponse)` clearly distinguishing
    `unconfigured`, `unavailable`, and `healthy`.
    """
    configured_url = _get_configured_ai_url()
    if not configured_url:
        return (
            status.HTTP_503_SERVICE_UNAVAILABLE,
            AIHealthResponse(
                status=AIServiceStatus.UNCONFIGURED,
                configured=False,
                reachable=False,
                detail="AI service URL is not configured.",
            ),
        )

    if not _is_valid_http_url(configured_url):
        return (
            status.HTTP_503_SERVICE_UNAVAILABLE,
            AIHealthResponse(
                status=AIServiceStatus.UNAVAILABLE,
                configured=True,
                reachable=False,
                detail="Configured AI_SERVICE_URL is invalid.",
            ),
        )

    try:
        async with create_ai_http_client(configured_url) as client:
            response = await client.get("/ai/health")
    except httpx.TimeoutException:
        return (
            status.HTTP_504_GATEWAY_TIMEOUT,
            AIHealthResponse(
                status=AIServiceStatus.UNAVAILABLE,
                configured=True,
                reachable=False,
                detail="AI service health check timed out.",
            ),
        )
    except httpx.RequestError:
        return (
            status.HTTP_503_SERVICE_UNAVAILABLE,
            AIHealthResponse(
                status=AIServiceStatus.UNAVAILABLE,
                configured=True,
                reachable=False,
                detail="AI service is unreachable.",
            ),
        )

    if response.status_code >= 400:
        return (
            status.HTTP_502_BAD_GATEWAY,
            AIHealthResponse(
                status=AIServiceStatus.UNAVAILABLE,
                configured=True,
                reachable=False,
                upstream_status_code=response.status_code,
                detail=f"AI service returned an unsuccessful status (HTTP {response.status_code}).",
            ),
        )

    parsed_payload: dict[str, Any] | list[Any] | None = None
    if response.content:
        try:
            decoded = response.json()
        except ValueError:
            return (
                status.HTTP_502_BAD_GATEWAY,
                AIHealthResponse(
                    status=AIServiceStatus.UNAVAILABLE,
                    configured=True,
                    reachable=False,
                    upstream_status_code=response.status_code,
                    detail="AI service returned an invalid JSON response.",
                ),
            )
        if not isinstance(decoded, (dict, list)):
            return (
                status.HTTP_502_BAD_GATEWAY,
                AIHealthResponse(
                    status=AIServiceStatus.UNAVAILABLE,
                    configured=True,
                    reachable=False,
                    upstream_status_code=response.status_code,
                    detail="AI service returned an unexpected JSON response format.",
                ),
            )
        parsed_payload = decoded

    return (
        status.HTTP_200_OK,
        AIHealthResponse(
            status=AIServiceStatus.HEALTHY,
            configured=True,
            reachable=True,
            upstream_status_code=response.status_code,
            upstream_payload=parsed_payload,
            detail="AI service is reachable.",
        ),
    )
