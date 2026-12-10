from __future__ import annotations

import httpx
import pytest

from judolhunter_browser_worker.audit_logger import AuditLogger
from judolhunter_browser_worker.schemas import AgentEvent, BrowserWorkerSettings


class _Response:
    raised = False

    def raise_for_status(self) -> None:
        self.raised = True


class _AsyncClient:
    requests: list[dict[str, object]] = []
    responses: list[_Response] = []

    def __init__(self, timeout: int) -> None:
        self.timeout = timeout

    async def __aenter__(self) -> "_AsyncClient":
        return self

    async def __aexit__(self, *args: object) -> None:
        return None

    async def post(self, url: str, headers: dict[str, str], json: dict[str, object]) -> _Response:
        response = _Response()
        self.requests.append({"url": url, "headers": headers, "json": json})
        self.responses.append(response)
        return response


def test_agent_event_defaults_to_canonical_browser_agent() -> None:
    event = AgentEvent(
        investigation_id="inv_1",
        target_id="target_1",
        channel="browser",
        event_type="browser_action",
        message="Browser action observed.",
    )

    assert event.agent_id == "browser-agent"
    assert event.agent_name == "Browser Agent"


@pytest.mark.asyncio
async def test_audit_logger_posts_event_and_checks_api_status(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _AsyncClient.requests.clear()
    _AsyncClient.responses.clear()
    monkeypatch.setattr(httpx, "AsyncClient", _AsyncClient)
    settings = BrowserWorkerSettings(api_url="http://api:4000", internal_api_key="secret")
    event = AgentEvent(
        investigation_id="inv_1",
        target_id="target_1",
        channel="browser",
        event_type="browser_action",
        message="Browser action observed.",
        metadata={"action": "click_element_by_index"},
    )

    await AuditLogger(settings).emit(event)

    assert _AsyncClient.requests == [
        {
            "url": "http://api:4000/api/internal/agent-events",
            "headers": {"x-internal-api-key": "secret"},
            "json": {
                "investigationId": "inv_1",
                "targetId": "target_1",
                "crawledPageId": None,
                "agentId": "browser-agent",
                "agentName": "Browser Agent",
                "channel": "browser",
                "eventType": "browser_action",
                "message": "Browser action observed.",
                "metadata": {"action": "click_element_by_index"},
                "createdAt": event.created_at.isoformat(),
            },
        }
    ]
    assert _AsyncClient.responses[0].raised is True
