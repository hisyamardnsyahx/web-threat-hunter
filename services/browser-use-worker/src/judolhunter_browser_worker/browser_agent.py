from __future__ import annotations

import json
import base64
import re
from typing import Any

from pydantic import ValidationError

from .audit_logger import AuditLogger
from .crawl_task import build_crawl_task
from .schemas import (
    AgentEvent,
    BrowserWorkerSettings,
    CrawlJob,
    CrawlResult,
    CrawlStatus,
    PaymentAccountMetadata,
    PaymentReconReport,
    LinkMetadata,
    LinkType,
)
from .screenshot_service import ScreenshotService
from .url_guard import UnsafeUrlError, validate_public_url

MAX_PAGES_PER_DOMAIN = 5
PROHIBITED_DOMAINS = [
    "localhost",
    "127.*",
    "10.*",
    "172.16.*",
    "172.17.*",
    "172.18.*",
    "172.19.*",
    "172.20.*",
    "172.21.*",
    "172.22.*",
    "172.23.*",
    "172.24.*",
    "172.25.*",
    "172.26.*",
    "172.27.*",
    "172.28.*",
    "172.29.*",
    "172.30.*",
    "172.31.*",
    "192.168.*",
    "*.telkomsel.com",
    "*.whatsapp.com",
]


async def run_browser_use_crawl(job: CrawlJob, settings: BrowserWorkerSettings) -> CrawlResult:
    """Run one Browser Use crawl job and return a validated structured result."""

    audit_logger = AuditLogger(settings)
    try:
        guard_result = validate_public_url(str(job.url))
    except UnsafeUrlError as exc:
        await audit_logger.emit(
            AgentEvent(
                investigation_id=job.investigation_id,
                target_id=job.target_id,
                channel="browser",
                event_type="failed",
                message=f"Blocked unsafe crawl URL: {exc}",
                metadata={"url": str(job.url)},
            )
        )
        return CrawlResult(url=str(job.url), status=CrawlStatus.blocked, error=str(exc))

    await audit_logger.emit(
        AgentEvent(
            investigation_id=job.investigation_id,
            target_id=job.target_id,
            channel="browser",
            event_type="started",
            message=f"Browser Use crawl started for {guard_result.hostname}",
            metadata={
                "url": guard_result.normalized_url,
                "resolved_ips": guard_result.resolved_ips,
            },
        )
    )

    try:
        Agent, Browser, ChatBrowserUse, ChatGoogle, ChatOpenAI, Tools = _browser_use_dependencies()
    except ImportError as exc:
        return CrawlResult(
            url=str(job.url),
            status=CrawlStatus.failed,
            error=f"browser-use is not installed. Run `uv sync`: {exc}",
        )

    llm = _create_llm(settings, ChatBrowserUse, ChatGoogle, ChatOpenAI)
    task = build_crawl_task(job, MAX_PAGES_PER_DOMAIN)
    tools = Tools(
        exclude_actions=[
            "read_file",
            "write_file",
            "replace_file",
            "save_as_pdf",
            "upload_file",
            "search_page",
        ]
    )

    best_result: CrawlResult | None = None
    attempt_mode = "local"
    browser = None
    history = None
    screenshot_base64 = None
    for attempt_mode in _browser_attempt_modes(settings):
        try:
            browser = Browser(**_browser_kwargs(settings, attempt_mode))
            history = await Agent(
                task=task,
                browser=browser,
                llm=llm,
                output_model_schema=PaymentReconReport,
                tools=tools,
                use_vision=True,
                max_failures=2,
                llm_timeout=settings.browser_timeout_seconds,
                step_timeout=settings.browser_timeout_seconds,
            ).run(max_steps=settings.browser_max_steps)

            action_summary = _history_action_summary(history)
            if action_summary["total"]:
                await audit_logger.emit(
                    AgentEvent(
                        investigation_id=job.investigation_id,
                        target_id=job.target_id,
                        channel="browser",
                        event_type="browser_action",
                        message=_format_action_summary_message(action_summary),
                        metadata={
                            "url": str(job.url),
                            "browser_use_mode": attempt_mode,
                            "action_summary": action_summary,
                        },
                    )
                )

            best_result = _postprocess_crawl_result(
                _coerce_history_result(history, str(job.url)), history
            )
            if best_result.status == CrawlStatus.success:
                break

        except Exception as exc:
            await audit_logger.emit(
                AgentEvent(
                    investigation_id=job.investigation_id,
                    target_id=job.target_id,
                    channel="browser",
                    event_type="failed",
                    message=f"Browser Use execution exception ({attempt_mode}): {exc}",
                    metadata={"url": str(job.url), "browser_use_mode": attempt_mode},
                )
            )
            best_result = CrawlResult(
                url=str(job.url),
                status=CrawlStatus.failed,
                error=f"Browser Use exception: {exc}",
            )
        finally:
            if browser is not None:
                if screenshot_base64 is None:
                    screenshot_base64 = _last_screenshot_base64(history)
                if screenshot_base64 is None:
                    screenshot_base64 = await _browser_session_screenshot_base64(browser)
                try:
                    await browser.close()
                except Exception:
                    pass
                browser = None

    screenshot_path = ""
    file_hash = ""
    if best_result is not None:
        try:
            screenshot_path, file_hash = ScreenshotService(settings).store_base64(
                job, screenshot_base64 or _last_screenshot_base64(history)
            )
        except Exception as exc:
            await audit_logger.emit(
                AgentEvent(
                    investigation_id=job.investigation_id,
                    target_id=job.target_id,
                    channel="scrape",
                    event_type="failed",
                    message=f"Screenshot storage failed: {exc}",
                    metadata={"url": str(job.url)},
                )
            )
        if screenshot_path:
            best_result.screenshot_path = screenshot_path
            await audit_logger.emit(
                AgentEvent(
                    investigation_id=job.investigation_id,
                    target_id=job.target_id,
                    channel="scrape",
                    event_type="screenshot_captured",
                    message=f"Saved execution screenshot to {screenshot_path}",
                    metadata={
                        "url": str(job.url),
                        "screenshot_path": screenshot_path,
                        "file_hash": file_hash,
                    },
                )
            )

        if best_result.status == CrawlStatus.success:
            await audit_logger.emit(
                AgentEvent(
                    investigation_id=job.investigation_id,
                    target_id=job.target_id,
                    channel="browser",
                    event_type="completed",
                    message="Browser Use extracted structured payment evidence.",
                    metadata={
                        "url": str(job.url),
                        "browser_use_mode": attempt_mode,
                    },
                )
            )
        else:
            await audit_logger.emit(
                AgentEvent(
                    investigation_id=job.investigation_id,
                    target_id=job.target_id,
                    channel="browser",
                    event_type="completed",
                    message="Browser Use completed but evidence was partial or empty.",
                    metadata={
                        "url": str(job.url),
                        "browser_use_mode": attempt_mode,
                    },
                )
            )
            
    return best_result or CrawlResult(status=CrawlStatus.failed)

def _browser_use_dependencies() -> tuple[Any, Any, Any, Any, Any, Any]:
    from browser_use import Agent, Browser, ChatBrowserUse, ChatGoogle, ChatOpenAI
    from browser_use.tools.service import Tools

    return Agent, Browser, ChatBrowserUse, ChatGoogle, ChatOpenAI, Tools


def _browser_attempt_modes(settings: BrowserWorkerSettings) -> list[str]:
    if settings.browser_use_mode == "cloud":
        return ["cloud"] if settings.browser_use_api_key else ["local"]
    if settings.browser_use_mode == "auto":
        return ["local", "cloud"] if settings.browser_use_api_key else ["local"]
    return ["local"]

def _browser_kwargs(settings: BrowserWorkerSettings, attempt_mode: str) -> dict[str, Any]:
    kwargs: dict[str, Any] = {
        "headless": settings.browser_headless,
        "disable_security": True,
        "prohibited_domains": PROHIBITED_DOMAINS,
    }
    if attempt_mode == "cloud" and settings.browser_use_api_key:
        kwargs["use_cloud"] = True
        kwargs["api_key"] = settings.browser_use_api_key
    return kwargs

def _create_llm(
    settings: BrowserWorkerSettings,
    chat_browser_use_cls: Any,
    chat_google_cls: Any,
    chat_openai_cls: Any,
) -> Any:
    return chat_openai_cls(
        base_url=settings.browser_llm_api_base_url,
        model=settings.browser_llm_model or "gpt-4o",
        api_key=settings.browser_llm_api_key or "not-needed",
    )

def _history_action_summary(history: Any) -> dict[str, int]:
    actions = _history_model_actions(history)
    if actions:
        counts: dict[str, int] = {}
        normalized = []
        for action_dict in actions:
            action = next(iter(action_dict.keys())) if isinstance(action_dict, dict) else "unknown"
            counts[action] = counts.get(action, 0) + 1
            normalized.append({"action": action, "payload": action_dict.get(action) if isinstance(action_dict, dict) else {}})
        return {"total": len(normalized), "counts": counts, "actions": normalized}

    summary: dict[str, Any] = {
        "navigate": 0,
        "click": 0,
        "input": 0,
        "scroll": 0,
        "search": 0,
        "other": 0,
        "total": 0,
        "counts": {},
        "actions": [],
    }
    for item in getattr(history, "history", []):
        model_output = getattr(item, "model_output", None)
        if not model_output:
            continue
        if hasattr(model_output, "action") and isinstance(model_output.action, list):
            for action_dict in model_output.action:
                action = next(iter(action_dict.keys())) if isinstance(action_dict, dict) else "unknown"
                summary["total"] += 1
                if action == "go_to_url":
                    summary["navigate"] += 1
                elif action == "click_element":
                    summary["click"] += 1
                elif action == "input_text":
                    summary["input"] += 1
                elif action in ("scroll_down", "scroll_up"):
                    summary["scroll"] += 1
                elif action == "search_google":
                    summary["search"] += 1
                else:
                    summary["other"] += 1
    return summary

def _history_model_actions(history: Any) -> list[dict[str, Any]]:
    value = _safe_history_value(history, "model_actions")
    return value if isinstance(value, list) else []


def _format_action_summary_message(summary: dict[str, int]) -> str:
    counts = summary.get("counts")
    if isinstance(counts, dict) and counts:
        parts = [f"{action} x{count}" for action, count in counts.items()]
        return f"Executed {summary['total']} browser actions: {', '.join(parts)}."

    parts = []
    if summary["navigate"]:
        parts.append(f"{summary['navigate']} navigations")
    if summary["click"]:
        parts.append(f"{summary['click']} clicks")
    if summary["input"]:
        parts.append(f"{summary['input']} inputs")
    if summary["scroll"]:
        parts.append(f"{summary['scroll']} scrolls")
    if summary["search"]:
        parts.append(f"{summary['search']} searches")
    if summary["other"]:
        parts.append(f"{summary['other']} other actions")
    if not parts:
        return "Executed 0 browser actions."
    return f"Executed {summary['total']} browser actions: {', '.join(parts)}."


def _coerce_history_result(history: Any, default_url: str) -> CrawlResult:
    candidates = _history_result_candidates(history)
    for candidate in candidates:
        parsed = _coerce_crawl_result_payload(candidate)
        if parsed is not None:
            return parsed

    salvaged = _coerce_free_text_extracts(candidates, default_url)
    if salvaged is not None:
        return salvaged

    return CrawlResult(
        url=default_url,
        status=CrawlStatus.failed,
        error="Browser Use did not return structured JSON.",
    )


def _history_result_candidates(history: Any) -> list[Any]:
    candidates: list[Any] = []

    for attr_name in ["structured_output", "final_result"]:
        value = _safe_history_value(history, attr_name)
        if value is not None:
            candidates.append(value)

    for attr_name in ["action_results", "all_results", "results"]:
        value = _safe_history_value(history, attr_name)
        if value is None:
            continue
        items = value if isinstance(value, list | tuple) else [value]
        for item in items:
            candidates.append(item)
            candidates.extend(_action_result_payloads(item))

    for action in _history_model_actions(history):
        candidates.append(action)
        if not isinstance(action, dict):
            continue
        for payload in action.values():
            candidates.append(payload)
            if isinstance(payload, dict):
                text = payload.get("text")
                if isinstance(text, str):
                    candidates.append(text)

    return candidates


def _safe_history_value(history: Any, attr_name: str) -> Any | None:
    value = getattr(history, attr_name, None)
    if value is None:
        return None
    if callable(value):
        try:
            return value()
        except Exception:
            return None
    return value


def _action_result_payloads(item: Any) -> list[Any]:
    payloads: list[Any] = []
    if hasattr(item, "model_dump") and callable(item.model_dump):
        try:
            payloads.append(item.model_dump(mode="json"))
        except TypeError:
            pass
    if hasattr(item, "extracted_content"):
        payloads.append(item.extracted_content)
    return payloads


def _coerce_crawl_result_payload(payload: Any) -> CrawlResult | None:
    recon = None
    if isinstance(payload, PaymentReconReport):
        recon = payload
    elif isinstance(payload, str):
        import json
        start = payload.find('{')
        end = payload.rfind('}')
        if start != -1 and end != -1:
            try:
                parsed_json = json.loads(payload[start:end+1])
                payload = parsed_json
            except Exception:
                pass

    if isinstance(payload, dict):
        try:
            recon = PaymentReconReport.model_validate(payload)
            if not recon.site_information.target_url and not recon.deposit_pages:
                recon = None
        except ValidationError:
            pass
            
        if recon is None:
            data = payload.get("data")
            if isinstance(data, dict):
                try:
                    recon = PaymentReconReport.model_validate(data)
                except ValidationError:
                    pass
            if not recon:
                done = payload.get("done")
                if isinstance(done, dict):
                    try:
                        recon = PaymentReconReport.model_validate(_unwrap_done_payload(payload))
                    except ValidationError:
                        pass
                        
    if recon is None:
        try:
            if isinstance(payload, str):
                return _parse_crawl_result_text(payload)
            elif isinstance(payload, dict):
                data = _unwrap_done_payload(payload)
                if isinstance(data, dict):
                    parsed_recon = _coerce_crawl_result_payload(data)
                    if parsed_recon is not None and parsed_recon.url:
                        return parsed_recon
                    return CrawlResult.model_validate(data)
        except Exception:
            return None
        return None

    status = CrawlStatus.success
    if not recon.deposit_pages and not recon.payment_methods and not recon.payment_destinations:
        status = CrawlStatus.partial_success
        
    links = []
    for dp in recon.deposit_pages:
        if dp.url:
            links.append(LinkMetadata(text="Deposit Page", href=dp.url, type=LinkType.deposit))
            
    payment_indicators = [
        indicator.lower() for indicator in recon.findings.payment_methods_found if indicator
    ]
    if recon.verification.required:
        payment_indicators.extend(
            indicator.lower() for indicator in recon.verification.types if indicator
        )
        
    accounts = []
    for dest in recon.payment_destinations:
        accounts.append(PaymentAccountMetadata(
            method=dest.method or "",
            bank_name=dest.provider or "",
            account_number=dest.account_or_wallet or "",
            account_holder=dest.recipient_name or "",
            raw_text=str(dest.additional_details)
        ))

    return CrawlResult(
        url=recon.site_information.target_url or "",
        final_url=recon.site_information.final_url or "",
        status=status,
        title=recon.site_information.page_title or "",
        meta_description="",
        visible_text=recon.findings.summary or "",
        links=links,
        buttons=[],
        forms=[],
        payment_indicators=payment_indicators,
        payment_accounts=accounts,
        gambling_indicators=[],
        screenshot_path="",
        error=""
    )


def _coerce_free_text_extracts(candidates: list[Any], default_url: str) -> CrawlResult | None:
    text = "\n".join(candidate for candidate in candidates if isinstance(candidate, str)).strip()
    if not text:
        return None

    lowered = text.lower()
    evidence_terms = [
        "registration succeeded",
        "authenticated",
        "deposit",
        "akun tujuan",
        "payment",
        "qris",
        "bank",
        "e-money",
        "pulsa",
    ]
    if not any(term in lowered for term in evidence_terms):
        return None

    indicators = []
    for term in ["registration", "authenticated", "deposit", "qris", "bank", "e-money", "pulsa", "rekening"]:
        if term in lowered:
            indicators.append(term)

    return _postprocess_crawl_result(
        CrawlResult(
            url=default_url,
            final_url=_extract_first_tag_value(text, "url") or default_url,
            status=CrawlStatus.partial_success,
            title="Browser Use extracted partial evidence",
            visible_text=text,
            payment_indicators=indicators,
            gambling_indicators=["deposit"] if "deposit" in lowered else [],
        )
    )

def _extract_first_tag_value(text: str, tag: str) -> str | None:
    match = re.search(rf"<{tag}>\s*(.*?)\s*</{tag}>", text, re.I | re.S)
    return match.group(1).strip() if match else None

def _parse_crawl_result_text(payload: str) -> CrawlResult | None:
    try:
        start = payload.find('{')
        end = payload.rfind('}')
        if start != -1 and end != -1:
            data = json.loads(payload[start:end+1])
            data = _unwrap_done_payload(data)
            if isinstance(data, dict):
                try:
                    return CrawlResult.model_validate(data)
                except ValidationError:
                    return _coerce_crawl_result_payload(data)
    except Exception:
        pass
    return None

def _unwrap_done_payload(data: dict[str, Any]) -> dict[str, Any]:
    done = data.get("done")
    if isinstance(done, dict):
        text = done.get("text")
        if isinstance(text, str):
            parsed_text = _json_object_from_text(text)
            if isinstance(parsed_text, dict):
                return parsed_text
        nested = done.get("data")
        if isinstance(nested, dict):
            return nested
        return done
    nested = data.get("data")
    if isinstance(nested, dict):
        return nested
    return data

def _json_object_from_text(text: str) -> dict[str, Any] | None:
    start = text.find('{')
    end = text.rfind('}')
    if start == -1 or end == -1:
        return None
    try:
        parsed = json.loads(text[start:end+1])
    except Exception:
        return None
    return parsed if isinstance(parsed, dict) else None

def _postprocess_crawl_result(result: CrawlResult, history: Any = None) -> CrawlResult:
    result.title = result.title.strip()[:200]
    result.meta_description = result.meta_description.strip()[:500]
    result.visible_text = result.visible_text.strip()[:10000]
    
    unique_indicators = {
        indicator.lower() for indicator in result.payment_indicators if indicator
    }
    for p in result.payment_accounts:
        if p.bank_name:
            unique_indicators.add(p.bank_name.lower())
        if p.method:
            unique_indicators.add(p.method.lower())
    result.payment_indicators = sorted(list(unique_indicators))
    _merge_accounts_from_text(result)
    return result

def _merge_accounts_from_text(result: CrawlResult) -> None:
    existing = {account.account_number for account in result.payment_accounts if account.account_number}
    text = result.visible_text or ""
    for match in re.finditer(r"\b(BCA|BRI|BNI|MANDIRI)\b[^\d]{0,40}([\d][\d .-]{5,24}\d)", text, re.I):
        bank_name = match.group(1).upper()
        account_number = re.sub(r"\D", "", match.group(2))
        if len(account_number) < 8 or len(account_number) > 16:
            continue
        if account_number.startswith("202") or account_number in existing:
            continue
        result.payment_accounts.append(
            PaymentAccountMetadata(
                method="bank",
                bank_name=bank_name,
                account_number=account_number,
                raw_text=match.group(0).strip(),
            )
        )
        existing.add(account_number)
        if "rekening" not in result.payment_indicators:
            result.payment_indicators.append("rekening")

def _last_screenshot_base64(history: Any) -> str | None:
    if not history:
        return None
    frames = getattr(history, "history", [])
    if not frames:
        return None
    for frame in reversed(frames):
        state = getattr(frame, "state", None)
        if not state:
            continue
        screenshot = getattr(state, "screenshot", None)
        if screenshot:
            return screenshot
    return None

async def _browser_session_screenshot_base64(browser: Any) -> str | None:
    take_screenshot = getattr(browser, "take_screenshot", None)
    if not callable(take_screenshot):
        return None
    try:
        screenshot_bytes = await take_screenshot(full_page=False, format="png")
    except Exception:
        return None
    if not screenshot_bytes:
        return None
    return base64.b64encode(screenshot_bytes).decode("utf-8")
