from __future__ import annotations

import logging

import httpx

from .schemas import AgentEvent, BrowserWorkerSettings
from .schemas import CrawlJob, CrawlResult

logger = logging.getLogger(__name__)


class AuditLogger:
    """Send worker events to the GamblingSweep API and keep failures non-fatal."""

    def __init__(self, settings: BrowserWorkerSettings) -> None:
        self.settings = settings

    def _headers(self) -> dict[str, str]:
        return {"x-internal-api-key": self.settings.internal_api_key}

    async def emit(self, event: AgentEvent) -> None:
        payload = {
            "investigationId": event.investigation_id,
            "targetId": event.target_id,
            "crawledPageId": event.crawled_page_id,
            "agentId": event.agent_id,
            "agentName": event.agent_name,
            "channel": event.channel,
            "eventType": event.event_type,
            "message": event.message,
            "metadata": event.metadata,
            "createdAt": event.created_at.isoformat(),
        }
        try:
            async with httpx.AsyncClient(timeout=5) as client:
                response = await client.post(
                    f"{self.settings.api_url}/api/internal/agent-events",
                    json=payload,
                    headers=self._headers(),
                )
                response.raise_for_status()
        except httpx.HTTPStatusError as exc:
            body = getattr(exc.response, "text", "")
            logger.warning(
                "Failed to post browser agent event: %s %s",
                exc,
                body[:500],
            )
        except httpx.HTTPError as exc:
            logger.warning("Failed to post browser agent event: %s", exc)
        except Exception:
            logger.exception("Unexpected browser agent event logging failure")
            return

    async def store_crawl_result(self, job: CrawlJob, result: CrawlResult) -> None:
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
                    json=payload,
                    headers=self._headers(),
                )
                response.raise_for_status()
        except httpx.HTTPStatusError as exc:
            body = getattr(exc.response, "text", "")
            logger.warning(
                "Failed to store browser crawl result: %s %s",
                exc,
                body[:500],
            )
        except httpx.HTTPError as exc:
            logger.warning("Failed to store browser crawl result: %s", exc)
        except Exception:
            logger.exception("Unexpected browser crawl result storage failure")
            return
