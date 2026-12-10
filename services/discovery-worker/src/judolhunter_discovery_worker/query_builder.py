from __future__ import annotations

from dataclasses import dataclass, field
from datetime import UTC, datetime
import math
import re
from urllib.parse import ParseResult, urlparse

from .exa_client import ExaSearchResult

NEGATIVE_TERMS = [
    "news",
    "artikel",
    "article",
    "blog",
    "media",
    "berita",
    "review",
    "tips",
    "panduan",
    "category",
    "tag",
    "author",
    "topic",
    "read",
    "kompas",
    "detik",
    "tribun",
    "cnn",
    "cnbc",
    "bisnis",
    "tempo",
]
NEGATIVE_FILTERS = " ".join(f"-{term}" for term in NEGATIVE_TERMS)

PAYMENT_TERMS = [
    "qris",
    "dana",
    "ovo",
    "gopay",
    "shopeepay",
    "linkaja",
    "pulsa",
    "rekening",
    "bank",
    "bca",
    "bri",
    "bni",
    "mandiri",
    "cimb",
]
OPERATIONAL_TERMS = [
    "login",
    "daftar",
    "register",
    "deposit",
    "depo",
    "withdraw",
    "wd",
    "wd cepat",
    "link alternatif",
    "bonus member baru",
    "bonus new member",
    "tanpa potongan",
    "depo 5k",
    "minimal deposit",
]
PROVIDER_GAME_TERMS = [
    "pragmatic",
    "pgsoft",
    "mahjong",
    "mahjong ways",
    "scatter",
    "scatter hitam",
    "maxwin",
    "gacor",
    "rtp",
    "slot gacor",
    "togel online",
    "casino online",
    "anti rungkat",
]
NOISE_TERMS = [
    "artikel",
    "article",
    "berita",
    "blog",
    "blogspot",
    "category",
    "tag",
    "author",
    "topic",
    "read more",
    "review",
    "tips",
    "panduan",
    "cara",
    "media",
    "news",
    "backlink",
    "finance",
    "ekonomi",
]
GENERIC_BRANDS = {
    "akun",
    "bonus",
    "daftar",
    "deposit",
    "gacor",
    "link",
    "login",
    "member",
    "qris",
    "raja",
    "register",
    "slot",
    "situs",
    "togel",
}
STOPWORDS = {
    "dan",
    "atau",
    "yang",
    "untuk",
    "dengan",
    "dari",
    "the",
    "this",
    "that",
    "online",
    "resmi",
}
PROTECTED_OPERATIONAL_PATHS = {"login", "register", "daftar", "deposit", "depo", "masuk"}
MEDIA_DOMAINS = [
    "bisnis.com",
    "cnbcindonesia.com",
    "cnnindonesia.com",
    "detik.com",
    "kompas.com",
    "kompasiana.com",
    "tempo.co",
    "tribunnews.com",
]


@dataclass
class KeywordMemoryEntry:
    term: str
    score: float
    frequency: int
    first_seen_at: datetime
    last_seen_at: datetime
    domains: set[str] = field(default_factory=set)


_KEYWORD_MEMORY: dict[str, KeywordMemoryEntry] = {}
_GENERATED_QUERIES: set[str] = set()


def build_query_variations(keyword: str) -> list[str]:
    base_keyword = _normalize_phrase(keyword)
    if not base_keyword:
        return []

    for term in _extract_terms(base_keyword):
        _remember_term(term, 1.2, "")

    learned_terms = _top_terms(10)
    payment_terms = _unique(
        [
            *[term for term in learned_terms if term in PAYMENT_TERMS],
            "qris",
            "dana",
            "ovo",
            "gopay",
        ]
    )

    candidates = [
        f'"{base_keyword}" deposit qris daftar login',
        f"{base_keyword} daftar akun deposit qris slot",
        f"{base_keyword} login member deposit dana tanpa potongan",
        f"{base_keyword} slot minimal deposit 10000 via qris",
        f"{base_keyword} rekening admin slot deposit daftar login",
        f"{base_keyword} nomor rekening deposit slot qris",
        f"{base_keyword} link alternatif daftar deposit bank slot",
        f"{base_keyword} promo member baru deposit ewallet qris",
        f"{base_keyword} situs resmi daftar deposit pulsa qris",
        f"{base_keyword} depo dana wd cepat",
        f"{base_keyword} daftar depo 5k qris",
        f"pgsoft {base_keyword} deposit qris",
        f"pragmatic {base_keyword} login",
        "mahjong ways deposit qris",
        "scatter maxwin slot deposit",
        f"{payment_terms[0]} tanpa potongan daftar slot",
        f"{payment_terms[1]} deposit login member",
        f"link alternatif {base_keyword} deposit",
        f"bonus new member {base_keyword} qris",
        f"wd cepat {base_keyword} dana",
    ]

    return _finalize_queries(candidates, 18)


def build_result_query_variations(results: list[ExaSearchResult], limit: int = 12) -> list[str]:
    """Create adaptive follow-up queries from operational-looking Exa results."""

    candidates: list[str] = []
    for result in results:
        parsed = _safe_url(result.url)
        if parsed is None:
            continue

        result_score = _score_result(result, parsed)
        if result_score < 1.2:
            continue

        domain = _normalized_domain(parsed)
        brand = _brand_term(result, parsed)
        terms = sorted(_unique(_extract_result_terms(result, parsed)), key=_score_term, reverse=True)

        for term in terms:
            _remember_term(term, _score_term(term) + result_score / 4, domain)

        if brand:
            _remember_term(brand, 1.4 + result_score / 5, domain)
            candidates.extend(
                [
                    f"{brand} login deposit",
                    f"{brand} deposit qris",
                    f"{brand} daftar depo dana",
                    f"{brand} register deposit qris",
                    f"{brand} link alternatif login",
                    f"{brand} rekening admin deposit",
                ]
            )

        payment_terms = [term for term in terms if term in PAYMENT_TERMS][:4]
        provider_terms = [
            term for term in terms if term in PROVIDER_GAME_TERMS and not _is_generic_query_seed(term)
        ][:8]

        if "scatter" in terms and "maxwin" in terms:
            candidates.extend(["scatter maxwin deposit qris", "scatter hitam maxwin slot"])
        if "mahjong" in terms:
            candidates.extend(["mahjong ways deposit qris", "mahjong deposit dana"])
        if "wd cepat" in terms:
            candidates.append("wd cepat deposit dana")
        if "depo 5k" in terms:
            candidates.append("depo 5k qris slot")

        for provider in provider_terms:
            candidates.extend(
                [
                    f"{provider} deposit qris",
                    f"{provider} login daftar",
                    f"{provider} slot gacor",
                ]
            )
        for payment in payment_terms:
            candidates.extend(
                [
                    f"{payment} deposit slot",
                    f"{payment} tanpa potongan daftar",
                ]
            )

    for term in _top_terms(8):
        if not _is_generic_query_seed(term):
            candidates.extend([f"{term} deposit qris", f"{term} login daftar"])

    return _finalize_queries(candidates, limit)


def _extract_result_terms(result: ExaSearchResult, parsed: ParseResult) -> list[str]:
    text = " ".join(
        [
            parsed.hostname or "",
            parsed.path,
            result.title,
            result.summary or "",
            result.text or "",
            *result.highlights,
        ]
    )
    return _extract_terms(text)


def _extract_terms(text: str) -> list[str]:
    normalized = _normalize_phrase(text)
    terms: list[str] = []
    for phrase in [*PAYMENT_TERMS, *OPERATIONAL_TERMS, *PROVIDER_GAME_TERMS]:
        if phrase in normalized:
            terms.append(phrase)
    for token in normalized.split():
        if _is_useful_term(token):
            terms.append(token)
    return _unique(terms)


def _score_result(result: ExaSearchResult, parsed: ParseResult) -> float:
    text = " ".join(
        [
            parsed.hostname or "",
            parsed.path,
            result.title,
            result.summary or "",
            result.text or "",
            *result.highlights,
        ]
    ).lower()
    operational_path_boost = _protected_path_score(parsed)
    positive_hits = sum(
        1 for term in [*PAYMENT_TERMS, *OPERATIONAL_TERMS, *PROVIDER_GAME_TERMS] if term in text
    )
    noise_hits = sum(1 for term in NOISE_TERMS if term in text)
    media_penalty = 2 if any(_normalized_domain(parsed).endswith(domain) for domain in MEDIA_DOMAINS) else 0
    article_penalty = 2.2 if _is_article_like(parsed, text) and operational_path_boost == 0 else 0
    return positive_hits * 0.6 + operational_path_boost - noise_hits * 0.35 - media_penalty - article_penalty


def _score_term(term: str) -> float:
    if term in PAYMENT_TERMS:
        return 3
    if term in OPERATIONAL_TERMS:
        return 2.6
    if term in PROVIDER_GAME_TERMS:
        return 2.4
    if term in GENERIC_BRANDS or term in STOPWORDS:
        return -1
    return 1 if len(term) >= 5 else 0.3


def _remember_term(term: str, score: float, domain: str) -> None:
    normalized = _normalize_phrase(term)
    if not _is_useful_term(normalized):
        return

    now = datetime.now(tz=UTC)
    existing = _KEYWORD_MEMORY.get(normalized)
    if existing is None:
        _KEYWORD_MEMORY[normalized] = KeywordMemoryEntry(
            term=normalized,
            score=score,
            frequency=1,
            first_seen_at=now,
            last_seen_at=now,
            domains={domain} if domain else set(),
        )
        return

    existing.frequency += 1
    existing.score += score
    existing.last_seen_at = now
    if domain:
        existing.domains.add(domain)


def _top_terms(limit: int) -> list[str]:
    now = datetime.now(tz=UTC)
    return [
        entry.term
        for entry in sorted(_KEYWORD_MEMORY.values(), key=lambda entry: _memory_rank(entry, now), reverse=True)
    ][:limit]


def _memory_rank(entry: KeywordMemoryEntry, now: datetime) -> float:
    age_hours = max(0, (now - entry.last_seen_at).total_seconds() / 3600)
    decay = math.pow(0.96, age_hours)
    domain_boost = min(len(entry.domains), 5) * 0.5
    return (entry.score + entry.frequency * 0.4 + domain_boost) * decay


def _brand_term(result: ExaSearchResult, parsed: ParseResult | None = None) -> str:
    parsed = parsed or urlparse(result.url)
    host_candidate = _host_brand_candidate(parsed)
    title_tokens = _normalize_phrase(result.title).split()
    title_candidate = next((token for token in title_tokens if _is_brand_candidate(token)), "")

    # Prefer a concise title brand only when it is clearly embedded in the host.
    if title_candidate and host_candidate and len(title_candidate) >= 6 and title_candidate in host_candidate:
        return title_candidate
    return _normalize_phrase(host_candidate or title_candidate)


def _host_brand_candidate(parsed: ParseResult) -> str:
    host = _normalized_domain(parsed)
    labels = [
        label
        for label in host.split(".")
        if len(label) >= 3 and label not in {"www", "com", "net", "org", "co", "id"}
    ]
    return next((label for label in labels if _is_brand_candidate(label)), labels[0] if labels else "")


def _is_brand_candidate(value: str) -> bool:
    normalized = _normalize_phrase(value)
    return bool(
        re.fullmatch(r"[a-z0-9]{4,24}", normalized)
        and normalized not in GENERIC_BRANDS
        and normalized not in STOPWORDS
    )


def _is_useful_term(term: str) -> bool:
    return bool(
        term
        and len(term) >= 3
        and term not in STOPWORDS
        and term not in NOISE_TERMS
        and not re.fullmatch(r"\d{1,4}", term)
    )


def _is_generic_query_seed(term: str) -> bool:
    tokens = term.split()
    return not tokens or tokens[0] in GENERIC_BRANDS or all(token in GENERIC_BRANDS for token in tokens)


def _protected_path_score(parsed: ParseResult) -> float:
    parts = [_normalize_phrase(part) for part in parsed.path.split("/") if part]
    return 2 if any(part in PROTECTED_OPERATIONAL_PATHS for part in parts) else 0


def _is_article_like(parsed: ParseResult, text: str) -> bool:
    path = parsed.path.lower()
    if re.search(r"/20\d{2}/(?:0?[1-9]|1[0-2])/(?:0?[1-9]|[12]\d|3[01])(?:/|$)", path):
        return True
    if any(
        part in path
        for part in ["/blog/", "/news/", "/artikel/", "/article/", "/category/", "/tag/", "/author/"]
    ):
        return True
    return sum(1 for term in NOISE_TERMS if term in text) >= 4


def _safe_url(value: str) -> ParseResult | None:
    parsed = urlparse(value)
    if parsed.scheme and parsed.netloc:
        return parsed
    return None


def _normalized_domain(parsed: ParseResult) -> str:
    return (parsed.hostname or "").lower().removeprefix("www.")


def _normalize_phrase(value: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9\s]+", " ", value.lower().replace("http://", " "))).strip()


def _normalize_query(value: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r'[^a-z0-9"\s]+', " ", value.lower())).strip()


def _finalize_queries(candidates: list[str], limit: int) -> list[str]:
    normalized = _unique(
        [
            f"{query} {NEGATIVE_FILTERS}"
            for query in (_normalize_query(candidate) for candidate in candidates)
            if len(query) >= 8
        ]
    )
    selected = normalized[:limit]
    _GENERATED_QUERIES.update(selected)
    return selected


def _unique(items: list[str]) -> list[str]:
    return list(dict.fromkeys(items))
