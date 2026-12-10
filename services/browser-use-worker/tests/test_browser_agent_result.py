from __future__ import annotations

import pytest
import judolhunter_browser_worker.browser_agent as browser_agent
from types import SimpleNamespace

from judolhunter_browser_worker.browser_agent import (
    _browser_attempt_modes,
    _browser_kwargs,
    _browser_session_screenshot_base64,
    _coerce_history_result,
    _format_action_summary_message,
    _history_action_summary,
    _parse_crawl_result_text,
    _postprocess_crawl_result,
    run_browser_use_crawl,
)
from judolhunter_browser_worker.schemas import (
    BrowserWorkerSettings,
    CrawlJob,
    CrawlResult,
    CrawlStatus,
    PaymentReconReport,
)


class _AuditLogger:
    def __init__(self) -> None:
        self.events = []

    async def emit(self, event) -> None:
        self.events.append(event)

def test_browser_agent_does_not_expose_http_fallback() -> None:
    assert not hasattr(browser_agent, "_fallback_http_crawl")

@pytest.mark.asyncio
async def test_browser_session_screenshot_base64_captures_browser_bytes() -> None:
    class Browser:
        async def take_screenshot(self, **kwargs):
            assert kwargs == {"full_page": False, "format": "png"}
            return b"png-bytes"

    assert await _browser_session_screenshot_base64(Browser()) == "cG5nLWJ5dGVz"

@pytest.mark.asyncio
async def test_run_browser_use_crawl_passes_payment_recon_output_schema(monkeypatch) -> None:
    captured: dict[str, object] = {}

    class FakeBrowser:
        def __init__(self, **kwargs) -> None:
            self.kwargs = kwargs

        async def close(self) -> None:
            return None

    class FakeAgent:
        def __init__(self, **kwargs) -> None:
            captured.update(kwargs)

        async def run(self, max_steps: int):
            captured["max_steps"] = max_steps

            class History:
                def structured_output(self) -> dict[str, object]:
                    return {
                        "site_information": {
                            "target_url": "https://example.com",
                            "final_url": "https://example.com/deposit",
                            "page_title": "Deposit",
                        },
                        "deposit_pages": [
                            {"url": "https://example.com/deposit", "accessible": True}
                        ],
                        "payment_destinations": [
                            {"method": "QRIS", "provider": "QRIS", "recipient_name": "Admin"}
                        ],
                    }

            return History()

    monkeypatch.setattr(
        browser_agent,
        "validate_public_url",
        lambda url: SimpleNamespace(hostname="example.com", normalized_url=url, resolved_ips=[]),
    )
    monkeypatch.setattr(browser_agent, "AuditLogger", lambda settings: _AuditLogger())
    monkeypatch.setattr(browser_agent, "_create_llm", lambda *args: object())

    class FakeTools:
        def __init__(self, **kwargs) -> None:
            captured["tools_kwargs"] = kwargs

    monkeypatch.setattr(
        browser_agent,
        "_browser_use_dependencies",
        lambda: (FakeAgent, FakeBrowser, object, object, object, FakeTools),
    )

    result = await run_browser_use_crawl(
        CrawlJob(
            investigationId="inv_1",
            targetId="target_1",
            url="https://example.com",
            depth=1,
        ),
        BrowserWorkerSettings(browser_max_steps=5),
    )

    assert captured["output_model_schema"] is PaymentReconReport
    assert result.status == CrawlStatus.success


def test_parse_crawl_result_text_accepts_structured_done_payload() -> None:
    result = _parse_crawl_result_text(
        """
        {
          "done": {
            "success": true,
            "data": {
              "url": "https://example.com/home?register",
              "final_url": "https://example.com/desktop/deposit/BANK",
              "status": "success",
              "title": "Deposit",
              "meta_description": "",
              "visible_text": "Deposit Bank BCA rekening 1234567890",
              "links": [],
              "buttons": ["Deposit"],
              "forms": [],
              "payment_indicators": ["deposit", "rekening"],
              "payment_accounts": [
                {
                  "method": "bank",
                  "bank_name": "BCA",
                  "account_number": "1234567890",
                  "account_holder": "PT AUDIT SLOT",
                  "raw_text": "BCA 1234567890 PT AUDIT SLOT"
                }
              ],
              "gambling_indicators": ["slot"],
              "screenshot_path": "",
              "error": ""
            }
          }
        }
        """
    )

    assert result is not None
    assert result.status == CrawlStatus.success
    assert result.final_url.endswith("/desktop/deposit/BANK")
    assert "rekening" in result.payment_indicators
    assert result.payment_accounts[0].bank_name == "BCA"


def test_parse_crawl_result_text_accepts_markdown_json_block() -> None:
    result = _parse_crawl_result_text(
        """
        ```json
        {
          "url": "https://example.com",
          "final_url": "https://example.com",
          "status": "success",
          "title": "Slot",
          "meta_description": "",
          "visible_text": "Slot deposit QRIS",
          "links": [],
          "buttons": [],
          "forms": [],
          "payment_indicators": ["qris"],
          "payment_accounts": [],
          "gambling_indicators": ["slot"],
          "screenshot_path": "",
          "error": ""
        }
        ```
        """
    )

    assert result is not None
    assert result.status == CrawlStatus.success
    assert result.status == CrawlStatus.success


def test_coerce_history_result_accepts_callable_structured_output() -> None:
    class History:
        def structured_output(self) -> dict[str, object]:
            return {
                "site_information": {
                    "target_url": "https://example.com/register",
                    "final_url": "https://example.com/deposit",
                    "page_title": "Deposit"
                },
                "deposit_pages": [{"url": "https://example.com/deposit", "accessible": True}],
                "payment_destinations": [{"method": "QRIS", "provider": "Gopay", "recipient_name": "Admin"}]
            }

    result = _coerce_history_result(History(), "https://example.com/register")

    assert result.status == CrawlStatus.success
    assert result.final_url == "https://example.com/deposit"
    assert result.status == CrawlStatus.success



def test_coerce_history_result_accepts_action_result_done_payload() -> None:
    class ActionResult:
        extracted_content = """
        {
          "done": {
            "success": true,
            "data": {
              "site_information": {
                  "target_url": "https://example.com",
                  "final_url": "https://example.com/deposit",
                  "page_title": "Deposit"
              },
              "deposit_pages": [{"url": "https://example.com/deposit", "accessible": true}],
              "payment_destinations": [{"method": "E-Wallet", "provider": "DANA", "recipient_name": "Admin"}]
            }
          }
        }
        """

    class History:
        def action_results(self) -> list[ActionResult]:
            return [ActionResult()]

    result = _coerce_history_result(History(), "https://example.com")

    assert result.status == CrawlStatus.success
    assert result.final_url == "https://example.com/deposit"
    assert result.status == CrawlStatus.success

def test_coerce_history_result_accepts_model_action_done_text_payload() -> None:
    class History:
        def model_actions(self) -> list[dict[str, object]]:
            return [
                {
                    "done": {
                        "success": False,
                        "text": """
                        {
                          "site_information": {
                            "target_url": "https://example.com",
                            "final_url": "https://example.com/register",
                            "page_title": "Register"
                          },
                          "registration": {"available": true, "status": "captcha_blocked"},
                          "verification": {"required": true, "types": ["CAPTCHA"]},
                          "deposit_pages": [],
                          "payment_methods": [],
                          "payment_destinations": [],
                          "findings": {"summary": "Registration reached; captcha blocked deposit."}
                        }
                        """,
                    }
                }
            ]

    result = _coerce_history_result(History(), "https://example.com")

    assert result.status == CrawlStatus.partial_success
    assert result.url == "https://example.com"
    assert result.final_url == "https://example.com/register"
    assert "captcha" in result.payment_indicators

def test_coerce_history_result_salvages_free_text_extracts_after_agent_timeout() -> None:
    class ActionResult:
        extracted_content = """
        <url>https://northislandexplorer.store/desktop/deposit</url>
        <result>
        Registration succeeded; authenticated state visible.
        Akun Tujuan visible:
        - BCA | 5735-5678-51
        - BRI | 0531-0101-7192-504
        Selected destination/details:
        - Name -> YAYAN AHMAD SAEPULOH
        - Account -> 5735-5678-51
        - Bank -> BCA
        Payment tabs -> QRIS; Bank; E-Money; Pulsa.
        </result>
        """

    class History:
        def action_results(self) -> list[ActionResult]:
            return [ActionResult()]

    result = _coerce_history_result(History(), "https://northislandexplorer.store/")

    assert result.status == CrawlStatus.partial_success
    assert result.url == "https://northislandexplorer.store/"
    assert result.final_url == "https://northislandexplorer.store/desktop/deposit"
    assert result.payment_accounts
    assert {account.bank_name for account in result.payment_accounts} >= {"BCA", "BRI"}
    assert "registration" in result.payment_indicators


def test_history_action_summary_counts_browser_use_actions() -> None:
    class History:
        def model_actions(self) -> list[dict[str, object]]:
            return [
                {"go_to_url": {"url": "https://example.com"}},
                {"click_element_by_index": {"index": 1}},
                {"input_text": {"index": 2, "text": "audit"}},
                {"done": {"success": True}},
            ]

    summary = _history_action_summary(History())

    assert summary["total"] == 4
    assert summary["counts"] == {
        "go_to_url": 1,
        "click_element_by_index": 1,
        "input_text": 1,
        "done": 1,
    }
    assert summary["actions"][1]["action"] == "click_element_by_index"


def test_format_action_summary_message_accepts_model_actions_summary() -> None:
    message = _format_action_summary_message(
        {
            "total": 2,
            "counts": {"go_to_url": 1, "done": 1},
            "actions": [
                {"action": "go_to_url", "payload": {"url": "https://example.com"}},
                {"action": "done", "payload": {"success": True}},
            ],
        }
    )

    assert message == "Executed 2 browser actions: go_to_url x1, done x1."

def test_postprocess_merges_payment_accounts_from_visible_text() -> None:
    result = _postprocess_crawl_result(
        _parse_crawl_result_text(
            """
            {
              "url": "https://example.com",
              "final_url": "https://example.com/deposit",
              "status": "success",
              "title": "Deposit",
              "meta_description": "",
              "visible_text": "Akun tujuan BCA 1234-5678-90 a/n PT TEST dan BRI 9988776655 an ADMIN TEST",
              "links": [],
              "buttons": [],
              "forms": [],
              "payment_indicators": ["deposit"],
              "payment_accounts": [],
              "gambling_indicators": ["slot"],
              "screenshot_path": "",
              "error": ""
            }
            """
        )
    )

    assert {account.bank_name for account in result.payment_accounts} >= {"BCA", "BRI"}
    assert "rekening" in result.payment_indicators


def test_postprocess_ignores_short_date_like_account_numbers() -> None:
    result = _postprocess_crawl_result(
        _parse_crawl_result_text(
            """
            {
              "url": "https://example.com",
              "final_url": "https://example.com",
              "status": "success",
              "title": "Article",
              "meta_description": "",
              "visible_text": "Slot QRIS update BCA 202611 artikel promo.",
              "links": [],
              "buttons": [],
              "forms": [],
              "payment_indicators": ["deposit"],
              "payment_accounts": [],
              "gambling_indicators": ["slot"],
              "screenshot_path": "",
              "error": ""
            }
            """
        )
    )

    assert result.payment_accounts == []


def test_postprocess_ignores_overlong_asset_like_account_numbers() -> None:
    result = _postprocess_crawl_result(
        _parse_crawl_result_text(
            """
            {
              "url": "https://example.com",
              "final_url": "https://example.com",
              "status": "success",
              "title": "Page",
              "meta_description": "",
              "visible_text": "Deposit Mandiri 1458969364512573871158493 untuk artikel.",
              "links": [],
              "buttons": [],
              "forms": [],
              "payment_indicators": ["deposit"],
              "payment_accounts": [],
              "gambling_indicators": ["slot"],
              "screenshot_path": "",
              "error": ""
            }
            """
        )
    )

    assert result.payment_accounts == []


def test_postprocess_ignores_rating_year_numbers_near_bank_terms() -> None:
    result = _postprocess_crawl_result(
        _parse_crawl_result_text(
            """
            {
              "url": "https://example.com",
              "final_url": "https://example.com",
              "status": "success",
              "title": "Slot BRI",
              "meta_description": "",
              "visible_text": "SLOT DEPOSIT BANK BRI terbaru maxwin 2025 88.888.777 Penilaian Merek",
              "links": [],
              "buttons": [],
              "forms": [],
              "payment_indicators": ["deposit"],
              "payment_accounts": [],
              "gambling_indicators": ["slot"],
              "screenshot_path": "",
              "error": ""
            }
            """
        )
    )

    assert result.payment_accounts == []



def test_auto_mode_stays_local_without_browser_use_api_key() -> None:
    settings = BrowserWorkerSettings.from_env({"BROWSER_USE_MODE": "auto"})

    assert _browser_attempt_modes(settings) == ["local"]


def test_docker_settings_rewrite_localhost_llm_gateway_to_host_docker_internal() -> None:
    settings = BrowserWorkerSettings.from_env(
        {
            "API_URL": "http://api:4000",
            "BROWSER_LLM_PROVIDER": "openai-compatible",
            "BROWSER_LLM_API_BASE_URL": "http://localhost:20128/v1",
        }
    )

    assert settings.browser_llm_api_base_url == "http://host.docker.internal:20128/v1"


def test_browser_kwargs_allow_external_gateways_but_block_private_and_ad_destinations() -> None:
    settings = BrowserWorkerSettings.from_env({})

    kwargs = _browser_kwargs(settings, "local")

    assert "allowed_domains" not in kwargs
    assert kwargs["headless"] is False
    assert kwargs["disable_security"] is True
    prohibited = kwargs["prohibited_domains"]
    assert "192.168.*" in prohibited
    assert "*.telkomsel.com" in prohibited
    assert "*.whatsapp.com" in prohibited





