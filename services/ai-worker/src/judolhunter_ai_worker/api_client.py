from __future__ import annotations

from typing import Any

import httpx

from .schemas import AIWorkerSettings, ClassificationResult, PaymentEvidenceResult


class JudolHunterApiClient:
    """Non-fatal internal API callback client for validated AI results."""

    def __init__(self, settings: AIWorkerSettings) -> None:
        self.settings = settings

    async def post_classification_result(
        self,
        payload: dict[str, Any],
        result: ClassificationResult,
        source_agent: str = "classifier-agent",
    ) -> None:
        await self._post(
            "/api/internal/classification-results",
            {
                "investigationId": payload.get("investigationId", ""),
                "targetId": payload.get("targetId", ""),
                "crawledPageId": payload.get("crawledPageId", ""),
                "sourceAgent": source_agent,
                "result": result.model_dump(mode="json"),
            },
        )

    async def post_extraction_result(
        self,
        payload: dict[str, Any],
        result: PaymentEvidenceResult,
        source_agent: str = "extractor-agent",
    ) -> None:
        await self._post(
            "/api/internal/extraction-results",
            {
                "investigationId": payload.get("investigationId", ""),
                "targetId": payload.get("targetId", ""),
                "crawledPageId": payload.get("crawledPageId", ""),
                "sourceAgent": source_agent,
                "result": result.model_dump(mode="json"),
            },
        )

    async def _post(self, path: str, body: dict[str, Any]) -> None:
        if not body.get("investigationId") or not body.get("targetId") or not body.get("crawledPageId"):
            return
        try:
            async with httpx.AsyncClient(timeout=10) as client:
                await client.post(
                    f"{self.settings.api_url}{path}",
                    headers={"x-internal-api-key": self.settings.internal_api_key},
                    json=body,
                )
        except httpx.HTTPError:
            return
