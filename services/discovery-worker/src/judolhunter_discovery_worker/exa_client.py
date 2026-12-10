from __future__ import annotations

import os
from typing import Any

import httpx
from pydantic import BaseModel, Field


class ExaSearchInput(BaseModel):
    query: str
    num_results: int = Field(alias="numResults", ge=1, le=100)
    search_type: str = Field(default="auto", alias="searchType")
    include_domains: list[str] | None = Field(default=None, alias="includeDomains")
    exclude_domains: list[str] | None = Field(default=None, alias="excludeDomains")


class ExaSearchResult(BaseModel):
    title: str = ""
    url: str
    published_date: str | None = Field(default=None, alias="publishedDate")
    author: str | None = None
    text: str | None = None
    highlights: list[str] = Field(default_factory=list)
    summary: str | None = None
    score: float | None = None
    crawl_intent: str = Field(default="unknown", alias="crawlIntent")


class ExaClient:
    def __init__(self) -> None:
        self.api_key = os.getenv("EXA_API_KEY", "")
        self.base_url = os.getenv("EXA_BASE_URL", "https://api.exa.ai")

    async def search(self, payload: ExaSearchInput) -> list[ExaSearchResult]:
        if not self.api_key:
            return []
        async with httpx.AsyncClient(timeout=30) as client:
            response = await client.post(
                f"{self.base_url}/search",
                headers={"x-api-key": self.api_key, "Content-Type": "application/json"},
                json={
                    "query": payload.query,
                    "type": "neural" if payload.search_type == "deep" else "keyword",
                    "useAutoprompt": False,
                    "numResults": payload.num_results,
                    "includeDomains": payload.include_domains,
                    "excludeDomains": payload.exclude_domains,
                    "contents": {"highlights": True, "summary": True},
                },
            )
            response.raise_for_status()
            data: dict[str, Any] = response.json()
        return [ExaSearchResult.model_validate(item) for item in data.get("results", [])]
