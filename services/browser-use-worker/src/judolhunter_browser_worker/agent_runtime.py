from __future__ import annotations

import time
from typing import Any

import httpx

from .schemas import BrowserWorkerSettings


class AgentRuntimeClient:
    def __init__(self, settings: BrowserWorkerSettings) -> None:
        self.settings = settings
        self._last_heartbeat = 0.0

    async def heartbeat(self, *, force: bool = False) -> None:
        if not force and time.monotonic() - self._last_heartbeat < 15:
            return
        self._last_heartbeat = time.monotonic()
        await self.emit("heartbeat", "Browser agent heartbeat.", {})

    async def job_started(self, investigation_id: str, target_id: str) -> float:
        started_at = time.perf_counter()
        await self.emit("started", "Browser agent started a crawl job.", {"investigationId": investigation_id, "targetId": target_id})
        return started_at

    async def job_completed(self, investigation_id: str, target_id: str, started_at: float) -> None:
        await self.emit(
            "completed",
            "Browser agent completed a crawl job.",
            {
                "investigationId": investigation_id,
                "targetId": target_id,
                "durationMs": round((time.perf_counter() - started_at) * 1000),
            },
        )

    async def job_failed(
        self,
        investigation_id: str,
        target_id: str,
        started_at: float,
        reason: str,
    ) -> None:
        await self.emit(
            "failed",
            f"Browser agent failed a crawl job: {reason}",
            {
                "investigationId": investigation_id,
                "targetId": target_id,
                "durationMs": round((time.perf_counter() - started_at) * 1000),
                "reason": reason,
            },
        )

    async def emit(self, event_type: str, message: str, metadata: dict[str, Any]) -> None:
        investigation_id = str(metadata.pop("investigationId", "") or "agent-runtime")
        target_id = metadata.pop("targetId", None)
        payload = {
            "investigationId": investigation_id,
            "targetId": target_id,
            "agentId": "browser-agent",
            "agentName": "Browser Agent",
            "channel": "browser",
            "eventType": event_type,
            "message": message,
            "metadata": {
                "role": "Guarded Browser Use crawl and screenshot capture",
                "channels": ["browser", "scrape"],
                **metadata,
            },
        }
        try:
            async with httpx.AsyncClient(timeout=5) as client:
                await client.post(
                    f"{self.settings.api_url}/api/internal/agent-events",
                    headers={"x-internal-api-key": self.settings.internal_api_key},
                    json=payload,
                )
        except httpx.HTTPError:
            return
