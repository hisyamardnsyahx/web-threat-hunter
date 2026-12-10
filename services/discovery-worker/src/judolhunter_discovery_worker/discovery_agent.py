from __future__ import annotations

from .exa_client import ExaClient, ExaSearchInput, ExaSearchResult
from .query_builder import build_query_variations, build_result_query_variations
from .result_ranker import dedupe_and_rank


class DiscoveryAgent:
    """Exa discovery agent that creates query variations and ranks URLs."""

    def __init__(self, exa_client: ExaClient | None = None) -> None:
        self.exa_client = exa_client or ExaClient()

    async def discover(self, *, keywords: list[str], search_mode: str, max_results: int) -> list[ExaSearchResult]:
        all_results: list[ExaSearchResult] = []
        queries = [query for keyword in keywords for query in build_query_variations(keyword)]
        if not queries:
            return []

        per_query_limit = max(5, min(12, max_results))
        seen_queries = set(queries)
        query_index = 0
        while query_index < len(queries):
            query = queries[query_index]
            query_index += 1
            if len(dedupe_and_rank(all_results)) >= max_results:
                break

            results = await self.exa_client.search(
                ExaSearchInput(query=query, numResults=per_query_limit, searchType=search_mode)
            )
            all_results.extend(results)
            if len(queries) < max_results * 2:
                for follow_up_query in build_result_query_variations(results):
                    if follow_up_query not in seen_queries:
                        seen_queries.add(follow_up_query)
                        queries.append(follow_up_query)

        return dedupe_and_rank(all_results)[:max_results]
