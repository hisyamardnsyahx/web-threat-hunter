from __future__ import annotations

import logging

import httpx

from .schemas import BrowserWorkerSettings, CrawlJob, CrawlResult

logger = logging.getLogger(__name__)


class JudolHunterApiClient:
    """Non-fatal internal API callback client for Browser Use crawl results."""

    def __init__(self, settings: BrowserWorkerSettings) -> None:
        self.settings = settings

    async def post_crawl_result(self, job: CrawlJob, result: CrawlResult) -> bool:
        payload = {
            "investigationId": job.investigation_id,
            "targetId": job.target_id,
            "sourceAgent": "browser-agent",
            "result": result.model_dump(mode="json"),
        }

        try:
            async with httpx.AsyncClient(timeout=10) as client:
                response = await client.post(
                    f"{self.settings.api_url}/api/internal/crawl-results",
                    headers={"x-internal-api-key": self.settings.internal_api_key},
                    json=payload,
                )
                response.raise_for_status()
                return True
        except httpx.HTTPStatusError as exc:
            response_text = exc.response.text[:500] if exc.response is not None else ""
            suffix = f"; response={response_text}" if response_text else ""
            logger.warning("Failed to post crawl result to %s: %s%s", self.settings.api_url, exc, suffix)
            return False
        except httpx.HTTPError as exc:
            logger.warning("Failed to post crawl result to %s: %s", self.settings.api_url, exc)
            return False
