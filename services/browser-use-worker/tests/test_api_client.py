from __future__ import annotations

import httpx
import pytest

from judolhunter_browser_worker.api_client import JudolHunterApiClient
from judolhunter_browser_worker.schemas import BrowserWorkerSettings, CrawlJob, CrawlResult, CrawlStatus


class _Response:
    def raise_for_status(self) -> None:
        return None


class _ErrorResponse:
    text = "target not found"

    def raise_for_status(self) -> None:
        request = httpx.Request("POST", "http://api:4000/api/internal/crawl-results")
        response = httpx.Response(404, request=request, text=self.text)
        raise httpx.HTTPStatusError("not found", request=request, response=response)


class _AsyncClient:
    requests: list[dict[str, object]] = []
    response_cls: type[object] = _Response

    def __init__(self, timeout: int) -> None:
        self.timeout = timeout

    async def __aenter__(self) -> "_AsyncClient":
        return self

    async def __aexit__(self, *args: object) -> None:
        return None

    async def post(self, url: str, headers: dict[str, str], json: dict[str, object]) -> _Response:
        self.requests.append({"url": url, "headers": headers, "json": json})
        return self.response_cls()


@pytest.mark.asyncio
async def test_api_client_posts_crawl_result(monkeypatch: pytest.MonkeyPatch) -> None:
    _AsyncClient.requests.clear()
    monkeypatch.setattr(httpx, "AsyncClient", _AsyncClient)
    settings = BrowserWorkerSettings(api_url="http://api:4000", internal_api_key="secret")
    job = CrawlJob(
        investigationId="inv_1",
        targetId="target_1",
        url="https://example.com/deposit",
        depth=1,
    )
    result = CrawlResult(
        url="https://example.com/deposit",
        final_url="https://example.com/deposit",
        status=CrawlStatus.success,
        title="Deposit",
        visible_text="QRIS deposit slot",
        payment_indicators=["QRIS"],
        gambling_indicators=["slot"],
    )

    posted = await JudolHunterApiClient(settings).post_crawl_result(job, result)

    assert posted is True
    assert _AsyncClient.requests == [
        {
            "url": "http://api:4000/api/internal/crawl-results",
            "headers": {"x-internal-api-key": "secret"},
            "json": {
                "investigationId": "inv_1",
                "targetId": "target_1",
                "sourceAgent": "browser-agent",
                "result": result.model_dump(mode="json"),
            },
        }
    ]


@pytest.mark.asyncio
async def test_api_client_reports_failed_crawl_result_post(
    monkeypatch: pytest.MonkeyPatch,
    caplog: pytest.LogCaptureFixture,
) -> None:
    _AsyncClient.requests.clear()
    _AsyncClient.response_cls = _ErrorResponse
    monkeypatch.setattr(httpx, "AsyncClient", _AsyncClient)
    settings = BrowserWorkerSettings(api_url="http://api:4000", internal_api_key="secret")
    job = CrawlJob(
        investigationId="inv_1",
        targetId="missing_target",
        url="https://example.com/deposit",
        depth=1,
    )

    with caplog.at_level("WARNING", logger="judolhunter_browser_worker.api_client"):
        posted = await JudolHunterApiClient(settings).post_crawl_result(job, CrawlResult())

    assert posted is False
    assert "target not found" in caplog.text
    _AsyncClient.response_cls = _Response
