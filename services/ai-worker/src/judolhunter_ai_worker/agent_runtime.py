from __future__ import annotations

import time
from typing import Any, Literal

import httpx

from .schemas import AIWorkerSettings

AgentKind = Literal["classifier", "extractor", "reporter"]

AGENT_CONFIG: dict[AgentKind, dict[str, Any]] = {
    "classifier": {
        "id": "classifier-agent",
        "name": "Classifier Agent",
        "channel": "classify",
        "role": "Risk classification and false-positive review",
        "channels": ["classify"],
    },
    "extractor": {
        "id": "extractor-agent",
        "name": "Extractor Agent",
        "channel": "extract",
        "role": "Payment and contact evidence extraction",
        "channels": ["extract"],
    },
    "reporter": {
        "id": "reporter-agent",
        "name": "Reporter Agent",
        "channel": "report",
        "role": "Intel report assembly",
        "channels": ["report"],
    },
}


class AgentRuntimeClient:
    def __init__(self, settings: AIWorkerSettings, kind: AgentKind) -> None:
        self.settings = settings
        self.kind = kind
        self.config = AGENT_CONFIG[kind]
        self._last_heartbeat = 0.0

    async def heartbeat(self, *, force: bool = False) -> None:
        if not force and time.monotonic() - self._last_heartbeat < 15:
            return
        self._last_heartbeat = time.monotonic()
        await self.emit("heartbeat", f"{self.config['name']} heartbeat.", {})

    async def job_started(self, payload: dict[str, Any]) -> float:
        started_at = time.perf_counter()
        await self.emit("started", f"{self.config['name']} started a job.", _job_metadata(payload))
        return started_at

    async def job_completed(self, payload: dict[str, Any], started_at: float) -> None:
        metadata = _job_metadata(payload)
        metadata["durationMs"] = round((time.perf_counter() - started_at) * 1000)
        await self.emit("completed", f"{self.config['name']} completed a job.", metadata)

    async def emit(self, event_type: str, message: str, metadata: dict[str, Any]) -> None:
        investigation_id = str(metadata.pop("investigationId", "") or "agent-runtime")
        payload = {
            "investigationId": investigation_id,
            "targetId": metadata.pop("targetId", None),
            "crawledPageId": metadata.pop("crawledPageId", None),
            "agentId": self.config["id"],
            "agentName": self.config["name"],
            "channel": self.config["channel"],
            "eventType": event_type,
            "message": message,
            "metadata": {
                "role": self.config["role"],
                "channels": self.config["channels"],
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


def _job_metadata(payload: dict[str, Any]) -> dict[str, Any]:
    return {
        "investigationId": payload.get("investigationId", ""),
        "targetId": payload.get("targetId"),
        "crawledPageId": payload.get("crawledPageId"),
    }
