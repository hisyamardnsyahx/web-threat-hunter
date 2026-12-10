from __future__ import annotations

import json

import httpx
import pytest

from judolhunter_discovery_worker.discovery_agent import DiscoveryAgent
from judolhunter_discovery_worker.exa_client import ExaClient, ExaSearchInput, ExaSearchResult
from judolhunter_discovery_worker.query_builder import build_query_variations, build_result_query_variations
from judolhunter_discovery_worker.result_ranker import dedupe_and_rank, infer_crawl_intent
from judolhunter_discovery_worker.schemas import DiscoveryJob, DiscoveryWorkerSettings
from judolhunter_discovery_worker.worker import _decode_payload


def test_decode_bullmq_mirror_payload() -> None:
    payload = _decode_payload(
        json.dumps(
            {
                "name": "DISCOVERY_JOB",
                "data": {
                    "investigationId": "inv_test",
                    "keywords": ["qris slot"],
                    "searchMode": "auto",
                    "maxResults": 3,
                },
            }
        )
    )

    job = DiscoveryJob.model_validate(payload)

    assert job.investigation_id == "inv_test"
    assert job.keywords == ["qris slot"]
    assert job.max_results == 3


def test_settings_use_internal_api_key_from_env() -> None:
    settings = DiscoveryWorkerSettings.from_env(
        {
            "REDIS_URL": "redis://redis:6379/0",
            "API_URL": "http://api:4000",
            "INTERNAL_API_KEY": "secret",
        }
    )

    assert settings.redis_url == "redis://redis:6379/0"
    assert settings.api_url == "http://api:4000"
    assert settings.internal_api_key == "secret"


@pytest.mark.anyio
async def test_exa_client_disables_autoprompt_for_transactional_queries(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    captured: dict[str, object] = {}

    class Response:
        def raise_for_status(self) -> None:
            return None

        def json(self) -> dict[str, object]:
            return {"results": []}

    class Client:
        def __init__(self, **_: object) -> None:
            return None

        async def __aenter__(self) -> "Client":
            return self

        async def __aexit__(self, *args: object) -> None:
            return None

        async def post(self, _url: str, **kwargs: object) -> Response:
            captured.update(kwargs)
            return Response()

    monkeypatch.setenv("EXA_API_KEY", "test-exa")
    monkeypatch.setattr(httpx, "AsyncClient", Client)

    await ExaClient().search(
        ExaSearchInput(query="slot qris -news", numResults=3, searchType="auto")
    )

    payload = captured["json"]
    assert isinstance(payload, dict)
    assert payload["type"] == "keyword"
    assert payload["useAutoprompt"] is False


def test_query_variations_include_bank_account_searches() -> None:
    queries = build_query_variations("qris slot")

    assert any("rekening admin slot deposit daftar login" in query for query in queries)
    assert any("nomor rekening deposit slot" in query for query in queries)


def test_query_variations_are_transactional_and_exclude_editorial_results() -> None:
    queries = build_query_variations("slot qris")

    joined = "\n".join(queries)
    assert len(queries) >= 14
    assert len(set(queries)) == len(queries)
    assert "site:" not in joined
    assert '"slot qris" deposit qris daftar login' in joined
    assert any("link alternatif" in query for query in queries)
    assert any("deposit qris" in query for query in queries)
    assert any("depo dana" in query for query in queries)
    assert any("pgsoft" in query or "pragmatic" in query for query in queries)
    assert any("minimal deposit" in query or "min depo" in query for query in queries)
    assert any("tanpa potongan" in query or "via qris" in query for query in queries)
    assert all("-news" in query for query in queries)
    assert all("-artikel" in query for query in queries)
    assert all("-blog" in query for query in queries)
    assert all("-kompas" in query for query in queries)
    assert all("-detik" in query for query in queries)




def test_result_query_variations_learn_from_discovered_site_terms() -> None:
    queries = build_result_query_variations(
        [
            ExaSearchResult(
                title="HAGOSLOT Daftar Deposit QRIS",
                url="https://hagoslot.example/register",
                summary="Login daftar deposit rekening bank BCA dan QRIS.",
            )
        ]
    )

    assert any(query.startswith("hagoslot ") for query in queries)
    assert any("hagoslot rekening admin deposit" in query for query in queries)
    assert any("hagoslot deposit qris" in query for query in queries)
    assert all("-artikel" in query for query in queries)


def test_result_query_variations_extract_adaptive_payment_provider_and_game_terms() -> None:
    queries = build_result_query_variations(
        [
            ExaSearchResult(
                title="Raja Maxwin Login Deposit QRIS",
                url="https://rajawin88.example/login",
                summary="Slot PGSoft mahjong ways scatter hitam maxwin deposit qris dana wd cepat.",
                highlights=["bonus new member", "anti rungkat", "depo 5k", "gopay ovo"],
                text="Daftar akun member baru dengan withdraw cepat via QRIS.",
            )
        ],
        limit=16,
    )

    joined = "\n".join(queries)
    assert len(queries) >= 8
    assert any("rajawin88 login deposit" in query for query in queries)
    assert "pgsoft deposit qris" in joined
    assert "mahjong ways deposit qris" in joined
    assert "scatter maxwin deposit qris" in joined
    assert "wd cepat deposit dana" in joined or "depo 5k qris slot" in joined
    assert all("-artikel" in query for query in queries)


def test_result_query_variations_suppress_article_spam_but_keep_operational_paths() -> None:
    queries = build_result_query_variations(
        [
            ExaSearchResult(
                title="Artikel cara deposit QRIS 2026",
                url="https://media.example/blog/cara-deposit-qris-slot/",
                summary="News artikel backlink dan panduan SEO tentang slot QRIS.",
            ),
            ExaSearchResult(
                title="Operasional88 Deposit QRIS",
                url="https://operasional88.example/deposit",
                summary="Login daftar deposit qris dana ovo gopay wd cepat.",
            ),
        ],
        limit=12,
    )

    assert not any(query.startswith("media ") for query in queries)
    assert any("operasional88 login deposit" in query for query in queries)
    assert any("operasional88 daftar depo dana" in query for query in queries)


def test_result_query_variations_prefers_hostname_brand_over_generic_title() -> None:
    queries = build_result_query_variations(
        [
            ExaSearchResult(
                title="Login daftar deposit slot gacor",
                url="https://bintangwd777.example/register",
                summary="Daftar login deposit QRIS DANA dan link alternatif.",
            )
        ]
    )

    assert any(query.startswith("bintangwd777 ") for query in queries)
    assert not any(query.startswith("login ") or query.startswith("slot ") for query in queries)


@pytest.mark.anyio
async def test_discovery_caps_total_results() -> None:
    class FakeExaClient:
        def __init__(self) -> None:
            self.calls = 0

        async def search(self, payload):
            self.calls += 1
            return [ExaSearchResult(title=f"Result {self.calls}", url=f"https://example{self.calls}.com")]

    client = FakeExaClient()
    results = await DiscoveryAgent(client).discover(keywords=["qris slot"], search_mode="auto", max_results=2)

    assert len(results) == 2
    assert client.calls == 2


@pytest.mark.anyio
async def test_discovery_keeps_enough_depth_per_query_after_query_expansion() -> None:
    class FakeExaClient:
        def __init__(self) -> None:
            self.num_results: list[int] = []

        async def search(self, payload):
            self.num_results.append(payload.num_results)
            return [ExaSearchResult(title="Result", url=f"https://example{len(self.num_results)}.com")]

    client = FakeExaClient()
    await DiscoveryAgent(client).discover(keywords=["qris slot"], search_mode="auto", max_results=10)

    assert client.num_results
    assert min(client.num_results) >= 5


@pytest.mark.anyio
async def test_discovery_adds_follow_up_queries_from_results() -> None:
    class FakeExaClient:
        def __init__(self) -> None:
            self.queries: list[str] = []

        async def search(self, payload):
            self.queries.append(payload.query)
            if len(self.queries) == 1:
                return [
                    ExaSearchResult(
                        title="HAGOSLOT Daftar Deposit QRIS",
                        url="https://hagoslot.example/register",
                        summary="Login daftar deposit rekening bank BCA dan QRIS.",
                    )
                ]
            return [ExaSearchResult(title=f"Result {len(self.queries)}", url=f"https://example{len(self.queries)}.com")]

    client = FakeExaClient()
    await DiscoveryAgent(client).discover(keywords=["qris slot"], search_mode="auto", max_results=20)

    assert any(query.startswith("hagoslot ") for query in client.queries)


def test_ranker_prioritizes_payment_and_sets_crawl_intent() -> None:
    results = dedupe_and_rank(
        [
            ExaSearchResult(
                title="Artikel komunitas",
                url="https://example.org/news",
                summary="Berita umum komunitas.",
                score=0.9,
            ),
            ExaSearchResult(
                title="Slot gacor deposit qris",
                url="https://target.example/register",
                summary="Daftar slot dengan deposit QRIS dan rekening bank.",
                score=0.2,
            ),
        ]
    )

    assert results[0].url == "https://target.example/register"
    assert results[0].crawl_intent == "deposit_gated"
    assert infer_crawl_intent(results[0]) == "deposit_gated"


def test_ranker_pushes_article_backlinks_below_operational_landing_pages() -> None:
    results = dedupe_and_rank(
        [
            ExaSearchResult(
                title="Cara deposit slot QRIS 2025 praktis",
                url="https://blog.example/2025/04/17/cara-deposit-slot-qris-2025-praktis/",
                summary="Artikel panduan dan backlink tentang cara deposit slot pakai QRIS.",
                score=0.92,
            ),
            ExaSearchResult(
                title="Slot QRIS login daftar",
                url="https://slotqris.example/",
                summary="Daftar, login, deposit QRIS, rekening bank, min depo, dan customer service.",
                score=0.25,
            ),
        ]
    )

    assert results[0].url == "https://slotqris.example/"
    assert results[0].crawl_intent == "deposit_gated"
    assert results[1].crawl_intent == "public_content_only"


def test_ranker_marks_long_editorial_slugs_as_public_content() -> None:
    result = ExaSearchResult(
        title="Deposit Slot Pakai QRIS: Cara Cepat dan Tips Aman",
        url="https://example.org/deposit-slot-pakai-qris-cara-cepat-aman-dan-tanpa-potongan/",
        summary="Artikel panduan dengan tips dan langkah deposit QRIS untuk slot online.",
        score=0.8,
    )

    ranked = dedupe_and_rank([result])

    assert ranked[0].crawl_intent == "public_content_only"


def test_ranker_keeps_blog_deposit_guides_public_content_only() -> None:
    result = ExaSearchResult(
        title="Cara Deposit Flyingslot via QRIS 2026",
        url="https://flyingslot.example/blog/cara-deposit-flyingslot-qris/",
        summary=(
            "Artikel panduan login, pilih deposit, QRIS, DANA, OVO, GoPay, "
            "rekening, dan minimal deposit slot."
        ),
        score=0.8,
    )

    ranked = dedupe_and_rank([result])

    assert ranked[0].crawl_intent == "public_content_only"
    assert infer_crawl_intent(result) == "public_content_only"


def test_ranker_keeps_hosted_blog_roots_public_content_only() -> None:
    result = ExaSearchResult(
        title="Demo blog deposit QRIS",
        url="https://demo-blog-sample.blogspot.com/",
        summary="Blogspot backlink berisi daftar login deposit QRIS rekening slot.",
        score=0.8,
    )

    ranked = dedupe_and_rank([result])

    assert ranked[0].crawl_intent == "public_content_only"
    assert infer_crawl_intent(result) == "public_content_only"


def test_ranker_blocks_common_bank_and_news_domains() -> None:
    results = dedupe_and_rank(
        [
            ExaSearchResult(title="BCA QRIS Bisnis", url="https://www.bca.co.id/id/bisnis/produk/qris", score=1.0),
            ExaSearchResult(title="QR Merchant Service BCA", url="https://qr.klikbca.com/", score=1.0),
            ExaSearchResult(title="12 CFR Deposit", url="https://www.ecfr.gov/current/title-12/deposit", score=1.0),
            ExaSearchResult(title="Remote Deposit PDF", url="https://example.com/remote-deposit-guide.pdf", score=1.0),
            ExaSearchResult(title="Kompas Slot QRIS", url="https://www.kompas.com/tag/slot-qris", score=1.0),
            ExaSearchResult(title="Detik Slot QRIS", url="https://news.detik.com/slot-qris", score=1.0),
            ExaSearchResult(title="Slot QRIS", url="https://slotqris.example/", score=0.1),
        ]
    )

    assert [result.url for result in results] == ["https://slotqris.example/"]
