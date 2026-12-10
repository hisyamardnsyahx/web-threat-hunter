from __future__ import annotations

import re
from urllib.parse import urlparse

from .exa_client import ExaSearchResult

BLOCKED_DOMAINS = {
    "bankmandiri.co.id",
    "bca.co.id",
    "klikbca.com",
    "bisnis.com",
    "cnbcindonesia.com",
    "cnnindonesia.com",
    "detik.com",
    "facebook.com",
    "google.com",
    "kompas.com",
    "kompasiana.com",
    "medcom.id",
    "tempo.co",
    "tribunnews.com",
    "wikipedia.org",
    "youtube.com",
}
HIGH_SIGNAL_TERMS = {
    "slot",
    "gacor",
    "rtp",
    "togel",
    "casino",
    "deposit",
    "depo",
    "qris",
    "dana",
    "rekening",
    "pulsa",
    "bank",
    "daftar",
    "login",
}
LOW_SIGNAL_TERMS = {
    "artikel",
    "backlink",
    "berita",
    "blog",
    "blogspot",
    "cara",
    "facebook",
    "forum",
    "mengapa",
    "panduan",
    "review",
    "tips",
    "wikipedia",
    "youtube",
}
ARTICLE_PATH_PATTERN = re.compile(r"/20\d{2}/(?:0?[1-9]|1[0-2])/(?:0?[1-9]|[12]\d|3[01])(?:/|$)")
ARTICLE_PATH_TERMS = {
    "article",
    "artikel",
    "berita",
    "blog",
    "cara",
    "mengapa",
    "news",
    "panduan",
    "post",
    "posts",
    "review",
    "tips",
}
OPERATIONAL_TERMS = {
    "ambil bonus",
    "customer service",
    "daftar",
    "deposit",
    "login",
    "masuk",
    "metode pembayaran",
    "min depo",
    "minimal deposit",
    "qris",
    "rekening",
    "withdraw",
}
OPERATIONAL_HOST_TERMS = {"slot", "qris", "depo", "deposit", "rtp", "gacor", "togel", "casino"}


def dedupe_and_rank(results: list[ExaSearchResult]) -> list[ExaSearchResult]:
    seen: set[str] = set()
    accepted: list[ExaSearchResult] = []
    for result in results:
        parsed = urlparse(result.url)
        domain = (parsed.hostname or "").removeprefix("www.")
        key = f"{domain}{parsed.path.rstrip('/')}"
        if not domain or _is_blocked_url(parsed) or key in seen:
            continue
        seen.add(key)
        accepted.append(_ranked_result(result))
    return sorted(accepted, key=lambda item: item.score or 0, reverse=True)


def _is_blocked_domain(domain: str) -> bool:
    return any(domain == blocked or domain.endswith(f".{blocked}") for blocked in BLOCKED_DOMAINS)

def _is_blocked_url(parsed_url) -> bool:
    domain = (parsed_url.hostname or "").removeprefix("www.").lower()
    path = parsed_url.path.lower()
    return _is_blocked_domain(domain) or domain.endswith(".gov") or path.endswith(".pdf")


def infer_crawl_intent(result: ExaSearchResult) -> str:
    parsed = urlparse(result.url)
    haystack = " ".join(
        [
            parsed.hostname or "",
            parsed.path,
            result.title,
            result.summary or "",
            result.text or "",
            " ".join(result.highlights),
        ]
    ).lower()

    if _is_hosted_blog(parsed) and not _is_explicit_operational_path(parsed):
        return "public_content_only"
    if _is_article_like(parsed, haystack) and not _is_operational_path(parsed):
        return "public_content_only"
    if any(term in haystack for term in {"deposit", "depo", "qris", "rekening", "pulsa", "dana"}):
        return "deposit_gated"
    if any(term in haystack for term in {"register", "daftar"}):
        return "needs_register"
    if "login" in haystack or "masuk" in haystack:
        return "needs_login"
    return "public_content_only"


def _ranked_result(result: ExaSearchResult) -> ExaSearchResult:
    parsed = urlparse(result.url)
    haystack = " ".join(
        [
            parsed.hostname or "",
            parsed.path,
            result.title,
            result.summary or "",
            result.text or "",
            " ".join(result.highlights),
        ]
    ).lower()
    high_signal_hits = sum(1 for term in HIGH_SIGNAL_TERMS if term in haystack)
    low_signal_hits = sum(1 for term in LOW_SIGNAL_TERMS if term in haystack)
    base_score = result.score or 0
    article_penalty = _article_penalty(parsed, haystack)
    operational_boost = _operational_landing_boost(parsed, haystack)
    adjusted_score = base_score + (high_signal_hits * 0.08) + operational_boost - (low_signal_hits * 0.12) - article_penalty
    return result.model_copy(
        update={
            "score": round(max(adjusted_score, 0), 6),
            "crawl_intent": infer_crawl_intent(result),
        }
    )


def _article_penalty(parsed_url, haystack: str) -> float:
    penalty = 0.0
    path = parsed_url.path.lower()
    path_parts = {part for part in path.split("/") if part}
    long_slug_parts = [part for part in path_parts if part.count("-") >= 4]

    if ARTICLE_PATH_PATTERN.search(path):
        penalty += 0.7
    if path_parts & ARTICLE_PATH_TERMS:
        penalty += 0.45
    if long_slug_parts and any(term in haystack for term in ARTICLE_PATH_TERMS):
        penalty += 0.45
    if any(term in path for term in {"/tag/", "/category/", "/author/"}):
        penalty += 0.35
    if sum(1 for term in LOW_SIGNAL_TERMS if term in haystack) >= 3:
        penalty += 0.35
    return penalty


def _operational_landing_boost(parsed_url, haystack: str) -> float:
    boost = 0.0
    hostname = (parsed_url.hostname or "").lower()
    path_parts = [part for part in parsed_url.path.split("/") if part]
    short_landing_path = not path_parts or (len(path_parts) == 1 and path_parts[0].count("-") <= 2)

    if short_landing_path:
        boost += 0.25
    if any(term in hostname for term in OPERATIONAL_HOST_TERMS):
        boost += 0.25
    operational_hits = sum(1 for term in OPERATIONAL_TERMS if term in haystack)
    if operational_hits >= 3:
        boost += 0.45
    elif operational_hits >= 2:
        boost += 0.25
    return boost


def _is_article_like(parsed_url, haystack: str) -> bool:
    return _article_penalty(parsed_url, haystack) >= 0.45


def _has_operational_landing_signal(parsed_url, haystack: str) -> bool:
    return _operational_landing_boost(parsed_url, haystack) >= 0.5


def _is_operational_path(parsed_url) -> bool:
    path_parts = [part.lower() for part in parsed_url.path.split("/") if part]
    if not path_parts:
        return True
    return len(path_parts) == 1 and path_parts[0] in {
        "daftar",
        "deposit",
        "depo",
        "login",
        "masuk",
        "register",
    }


def _is_hosted_blog(parsed_url) -> bool:
    hostname = (parsed_url.hostname or "").lower()
    return any(hostname == host or hostname.endswith(f".{host}") for host in {"blogspot.com", "wordpress.com"})


def _is_explicit_operational_path(parsed_url) -> bool:
    path_parts = [part.lower() for part in parsed_url.path.split("/") if part]
    return len(path_parts) == 1 and path_parts[0] in {
        "daftar",
        "deposit",
        "depo",
        "login",
        "masuk",
        "register",
    }
