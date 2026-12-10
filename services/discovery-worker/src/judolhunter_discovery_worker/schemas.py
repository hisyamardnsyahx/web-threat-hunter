from __future__ import annotations

from typing import Any

from pydantic import BaseModel, ConfigDict, Field


class DiscoveryJob(BaseModel):
    """Validated Redis payload for autonomous/site discovery jobs."""

    investigation_id: str = Field(alias="investigationId")
    keywords: list[str] = Field(default_factory=list)
    seed_urls: list[str] = Field(default_factory=list, alias="seedUrls")
    search_mode: str = Field(default="auto", alias="searchMode")
    max_results: int = Field(default=20, ge=1, le=100, alias="maxResults")

    model_config = ConfigDict(populate_by_name=True, extra="ignore")


class DiscoveryWorkerSettings(BaseModel):
    """Environment-backed settings for discovery worker callbacks."""

    redis_url: str = "redis://localhost:6379/0"
    api_url: str = "http://localhost:4000"
    internal_api_key: str = "dev-internal-key"

    model_config = ConfigDict(extra="ignore")

    @classmethod
    def from_env(cls, env: dict[str, str]) -> "DiscoveryWorkerSettings":
        return cls(
            redis_url=env.get("REDIS_URL", "redis://localhost:6379/0"),
            api_url=env.get("API_URL", "http://localhost:4000"),
            internal_api_key=env.get("INTERNAL_API_KEY", "dev-internal-key"),
        )


class DiscoveryCallbackResult(BaseModel):
    title: str = ""
    url: str
    summary: str | None = None
    highlights: list[str] = Field(default_factory=list)
    score: float | None = None
    sourceQuery: str = ""
    crawlIntent: str = "unknown"

    model_config = ConfigDict(extra="ignore")


class DiscoveryCallbackPayload(BaseModel):
    investigationId: str
    sourceAgent: str = "discovery-agent"
    results: list[DiscoveryCallbackResult]

    def as_json(self) -> dict[str, Any]:
        return self.model_dump(mode="json")
