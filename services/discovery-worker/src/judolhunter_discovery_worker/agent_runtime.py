from __future__ import annotations

import time
from typing import Any

import httpx

from .schemas import DiscoveryWorkerSettings


class AgentRuntimeClient:
    def __init__(self, settings: DiscoveryWorkerSettings) -> None:
        self.settings = settings
        self._last_heartbeat = 0.0

    async def heartbeat(self, *, force: bool = False) -> None:
        if not force and time.monotonic() - self._last_heartbeat < 15:
            return
        self._last_heartbeat = time.monotonic()
        await self.emit("heartbeat", "Discovery agent heartbeat.", {})

    async def job_started(self, investigation_id: str) -> float:
        started_at = time.perf_counter()
        await self.emit("started", "Discovery agent started a job.", {"investigationId": investigation_id})
        return started_at

    async def job_completed(self, investigation_id: str, started_at: float, result_count: int) -> None:
        await self.emit(
            "completed",
            f"Discovery agent completed a job with {result_count} result(s).",
            {
                "investigationId": investigation_id,
                "durationMs": round((time.perf_counter() - started_at) * 1000),
                "resultCount": result_count,
            },
        )

    async def emit(self, event_type: str, message: str, metadata: dict[str, Any]) -> None:
        investigation_id = str(metadata.pop("investigationId", "") or "agent-runtime")
        payload = {
            "investigationId": investigation_id,
            "agentId": "discovery-agent",
            "agentName": "Discovery Agent",
            "channel": "search",
            "eventType": event_type,
            "message": message,
            "metadata": {
                "role": "Exa query expansion and URL discovery",
                "channels": ["search"],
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
