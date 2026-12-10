from __future__ import annotations

import logging

import httpx

from .exa_client import ExaSearchResult
from .schemas import DiscoveryCallbackPayload, DiscoveryCallbackResult, DiscoveryJob, DiscoveryWorkerSettings

logger = logging.getLogger(__name__)


class JudolHunterApiClient:
    """Non-fatal internal API callback client for discovered site results."""

    def __init__(self, settings: DiscoveryWorkerSettings) -> None:
        self.settings = settings

    async def post_discovery_results(self, job: DiscoveryJob, results: list[ExaSearchResult]) -> None:
        if not job.investigation_id or not results:
            return

        source_query = ", ".join(job.keywords)
        payload = DiscoveryCallbackPayload(
            investigationId=job.investigation_id,
            results=[
                DiscoveryCallbackResult(
                    title=result.title,
                    url=result.url,
                    summary=_truncate(result.summary, 1000),
                    highlights=[_truncate(highlight, 500) for highlight in result.highlights[:3]],
                    score=result.score,
                    sourceQuery=source_query,
                    crawlIntent=result.crawl_intent,
                )
                for result in results[: job.max_results]
            ],
        )
        try:
            async with httpx.AsyncClient(timeout=10) as client:
                response = await client.post(
                    f"{self.settings.api_url}/api/internal/discovery-results",
                    headers={"x-internal-api-key": self.settings.internal_api_key},
                    json=payload.as_json(),
                )
                response.raise_for_status()
        except httpx.HTTPError as exc:
            logger.warning("Failed to post discovery results to %s: %s", self.settings.api_url, exc)
            return


def _truncate(value: str | None, max_length: int) -> str | None:
    if value is None or len(value) <= max_length:
        return value
    return f"{value[:max_length].rstrip()}..."
