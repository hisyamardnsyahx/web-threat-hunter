from __future__ import annotations

import json
from urllib.parse import urljoin, urlparse

from .llm_client import LLMJsonClient
from .prompts import build_classification_system_prompt
from .schemas import AIWorkerSettings, ClassificationResult, GamblingCategory, RiskLevel

GAMBLING_KEYWORDS = {
    "slot": GamblingCategory.slot,
    "casino": GamblingCategory.casino,
    "togel": GamblingCategory.togel,
    "sportsbook": GamblingCategory.sportsbook,
    "bola": GamblingCategory.sportsbook,
    "poker": GamblingCategory.poker,
    "rtp": GamblingCategory.slot,
    "jackpot": GamblingCategory.slot,
}

PAYMENT_KEYWORDS = {
    "deposit",
    "withdraw",
    "rekening",
    "qris",
    "dana",
    "ovo",
    "gopay",
    "shopeepay",
    "linkaja",
    "whatsapp",
    "admin",
    "wd",
    "depo",
}

CTA_KEYWORDS = {"daftar", "login", "bonus new member", "promo"}
FALSE_POSITIVE_CONTEXT = {
    "artikel",
    "article",
    "berita",
    "news",
    "blog",
    "backlink",
    "seo",
    "review",
    "ulasan",
    "directory",
    "direktori",
}
TRANSACTION_CONTEXT = {
    "deposit",
    "depo",
    "withdraw",
    "wd",
    "rekening",
    "qris",
    "transfer",
    "admin",
    "whatsapp",
    "daftar",
    "login",
    "register",
    "masuk",
}


def classify_page(
    *,
    url: str,
    title: str,
    meta_description: str,
    visible_text: str,
    links: list[dict],
    buttons: list[str],
    payment_indicators: list[str],
    gambling_indicators: list[str],
    exa_context: str = "",
) -> ClassificationResult:
    """Classify a crawled page with deterministic heuristics ready for LLM augmentation."""

    haystack = " ".join(
        [
            url,
            title,
            meta_description,
            visible_text,
            exa_context,
            " ".join(payment_indicators),
            " ".join(gambling_indicators),
            " ".join(buttons),
            " ".join(str(link.get("text", "")) for link in links),
        ]
    ).lower()

    matched_gambling = [keyword for keyword in GAMBLING_KEYWORDS if keyword in haystack]
    matched_payment = [keyword for keyword in PAYMENT_KEYWORDS if keyword in haystack]
    matched_cta = [keyword for keyword in CTA_KEYWORDS if keyword in haystack]
    matched_false_positive = [keyword for keyword in FALSE_POSITIVE_CONTEXT if keyword in haystack]
    has_operational_flow = _has_operational_flow(
        url=url,
        visible_text=visible_text,
        links=links,
        buttons=buttons,
        matched_payment=matched_payment,
        matched_cta=matched_cta,
        matched_false_positive=matched_false_positive,
    )
    matched = sorted(set(matched_gambling + matched_payment + matched_cta))

    score = 0.0
    score += min(len(matched_gambling) * 0.18, 0.45)
    score += min(len(matched_payment) * 0.12, 0.35)
    score += min(len(matched_cta) * 0.08, 0.16)
    if matched_false_positive and not has_operational_flow:
        score = min(score, 0.28)
    elif matched_false_positive:
        score = min(score, 0.55)
    if matched_gambling and not has_operational_flow:
        score = min(score, 0.34)
    if has_operational_flow and matched_gambling and matched_payment:
        score = max(score, 0.66)
    score = min(score, 0.98)

    category = _pick_category(matched_gambling)
    if score >= 0.85:
        label = "confirmed_gambling_indicator"
        risk = RiskLevel.critical
    elif score >= 0.65:
        label = "suspected_gambling"
        risk = RiskLevel.high
    elif score >= 0.35:
        label = "possible_gambling"
        risk = RiskLevel.medium
    else:
        label = "non_gambling"
        risk = RiskLevel.low
        category = GamblingCategory.non_gambling

    return ClassificationResult(
        is_gambling_related=label != "non_gambling" and has_operational_flow,
        label=label,
        category=category,
        confidence=round(score, 2),
        risk_level=risk,
        reasoning=_reasoning(matched_gambling, matched_payment, matched_cta, matched_false_positive, has_operational_flow),
        matched_keywords=matched,
        evidence_indicators=payment_indicators + gambling_indicators,
        false_positive_risk=_false_positive_risk(matched_false_positive, has_operational_flow, matched_payment),
    )


async def classify_page_with_llm(
    *,
    settings: AIWorkerSettings,
    url: str,
    title: str,
    meta_description: str,
    visible_text: str,
    links: list[dict],
    buttons: list[str],
    payment_indicators: list[str],
    gambling_indicators: list[str],
    exa_context: str = "",
) -> ClassificationResult:
    """Classify a page with an LLM when configured, otherwise use deterministic rules."""

    fallback = classify_page(
        url=url,
        title=title,
        meta_description=meta_description,
        visible_text=visible_text,
        links=links,
        buttons=buttons,
        payment_indicators=payment_indicators,
        gambling_indicators=gambling_indicators,
        exa_context=exa_context,
    )
    client = LLMJsonClient(settings)
    result = await client.complete_json(
        system_prompt=build_classification_system_prompt(),
        user_prompt=json.dumps(
            {
                "task": "Classify whether this page is related to online gambling.",
                "required_schema": ClassificationResult.model_json_schema(),
                "page": {
                    "url": url,
                    "title": title,
                    "meta_description": meta_description,
                    "visible_text": visible_text[:6000],
                    "links": links[:80],
                    "buttons": buttons[:80],
                    "payment_indicators": payment_indicators,
                    "gambling_indicators": gambling_indicators,
                    "exa_context": exa_context[:2000],
                },
                "deterministic_baseline": fallback.model_dump(mode="json"),
            },
            ensure_ascii=False,
        ),
        output_model=ClassificationResult,
    )
    return _apply_false_positive_guard(result or fallback, fallback)


def _pick_category(matched_gambling: list[str]) -> GamblingCategory:
    for keyword in matched_gambling:
        return GAMBLING_KEYWORDS[keyword]
    return GamblingCategory.unknown


def _has_operational_flow(
    *,
    url: str,
    visible_text: str,
    links: list[dict],
    buttons: list[str],
    matched_payment: list[str],
    matched_cta: list[str],
    matched_false_positive: list[str],
) -> bool:
    button_text = " ".join(buttons).lower()
    internal_link_text = " ".join(
        f"{link.get('text', '')} {link.get('href', '')}"
        for link in links
        if _is_internal_operational_link(url, str(link.get("href", "")))
    ).lower()
    external_link_text = " ".join(
        f"{link.get('text', '')} {link.get('href', '')}"
        for link in links
        if not matched_false_positive and _is_external_operational_link(str(link.get("href", "")))
    ).lower()
    has_payment = bool(matched_payment)
    page_text = visible_text.lower()
    has_observed_authenticated_payment = all(
        term in page_text
        for term in ("authenticated", "deposit")
    ) and any(term in page_text for term in ("qris", "bank", "virtual", "rekening", "e-money", "pulsa"))
    interactive_text = f"{button_text} {internal_link_text} {external_link_text}"
    has_interactive_entry = any(word in interactive_text for word in ("daftar", "login", "register", "masuk"))
    has_interactive_payment = any(word in interactive_text for word in TRANSACTION_CONTEXT)
    return has_payment and (has_interactive_entry or has_interactive_payment or has_observed_authenticated_payment)


def _is_internal_operational_link(page_url: str, href: str) -> bool:
    if not href or href.startswith(("#", "javascript:", "mailto:", "tel:")):
        return False
    parsed_page = urlparse(page_url)
    if not parsed_page.hostname:
        return False
    absolute = urljoin(page_url, href)
    parsed_href = urlparse(absolute)
    if parsed_href.scheme not in {"http", "https"}:
        return False
    page_host = parsed_page.hostname.lower().removeprefix("www.")
    href_host = (parsed_href.hostname or "").lower().removeprefix("www.")
    if href_host != page_host:
        return False
    return any(term in absolute.lower() for term in TRANSACTION_CONTEXT)


def _is_external_operational_link(href: str) -> bool:
    if not href or href.startswith(("#", "javascript:", "mailto:", "tel:")):
        return False
    parsed_href = urlparse(href)
    hostname = (parsed_href.hostname or "").lower().removeprefix("www.")
    if parsed_href.scheme not in {"http", "https"} or not hostname:
        return False
    if hostname in {"facebook.com", "instagram.com", "tiktok.com", "x.com", "youtube.com", "wa.me", "whatsapp.com"}:
        return False
    value = href.lower()
    has_operational_host = any(term in hostname for term in ("slot", "qris", "depo", "gacor", "togel", "casino"))
    has_operational_path = any(term in value for term in TRANSACTION_CONTEXT)
    return has_operational_host and has_operational_path


def _apply_false_positive_guard(result: ClassificationResult, fallback: ClassificationResult) -> ClassificationResult:
    if fallback.is_gambling_related:
        return result
    if result.label == "non_gambling":
        return result
    return fallback.model_copy(
        update={
            "reasoning": f"{fallback.reasoning} LLM positive classification was suppressed because the page lacked deposit/login/payment flow evidence.",
            "false_positive_risk": "High: article/backlink or generic mention without operational deposit/login/payment evidence.",
        }
    )


def _false_positive_risk(false_positive_terms: list[str], has_operational_flow: bool, payment: list[str]) -> str:
    if false_positive_terms and not has_operational_flow:
        return "High: article/backlink or generic mention without operational deposit/login/payment evidence."
    if not has_operational_flow:
        return "High unless deposit/login/payment flow is confirmed."
    if payment:
        return "Low when gambling terms appear with operational deposit/login/payment indicators."
    return "Medium until payment flow is confirmed."


def _reasoning(
    gambling: list[str],
    payment: list[str],
    cta: list[str],
    false_positive_terms: list[str],
    has_operational_flow: bool,
) -> str:
    if not gambling and not payment:
        return "No strong gambling or payment indicators were found."
    parts: list[str] = []
    if gambling:
        parts.append(f"gambling indicators: {', '.join(sorted(gambling))}")
    if payment:
        parts.append(f"payment/contact indicators: {', '.join(sorted(payment))}")
    if cta:
        parts.append(f"registration or promotion calls-to-action: {', '.join(sorted(cta))}")
    if false_positive_terms:
        parts.append(f"false-positive context: {', '.join(sorted(false_positive_terms))}")
    if not has_operational_flow:
        parts.append("no deposit/login/payment flow evidence confirmed")
    return "; ".join(parts)
