from __future__ import annotations

from enum import Enum
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field


class RiskLevel(str, Enum):
    low = "low"
    medium = "medium"
    high = "high"
    critical = "critical"


class GamblingCategory(str, Enum):
    slot = "slot"
    casino = "casino"
    sportsbook = "sportsbook"
    togel = "togel"
    poker = "poker"
    unknown = "unknown"
    non_gambling = "non_gambling"


class ClassificationResult(BaseModel):
    is_gambling_related: bool
    label: str
    category: GamblingCategory
    confidence: float = Field(ge=0, le=1)
    risk_level: RiskLevel
    reasoning: str
    matched_keywords: list[str] = Field(default_factory=list)
    evidence_indicators: list[str] = Field(default_factory=list)
    false_positive_risk: str = ""


class BankAccountEvidence(BaseModel):
    bank_name: str = ""
    account_number: str
    account_holder: str = ""
    surrounding_text: str
    confidence: float = Field(ge=0, le=1)


class PhoneEvidence(BaseModel):
    number: str
    type: str = "unknown"
    surrounding_text: str
    confidence: float = Field(ge=0, le=1)


class EwalletEvidence(BaseModel):
    provider: str
    identifier: str = ""
    surrounding_text: str
    confidence: float = Field(ge=0, le=1)


class PaymentEvidenceResult(BaseModel):
    bank_accounts: list[BankAccountEvidence] = Field(default_factory=list)
    phone_numbers: list[PhoneEvidence] = Field(default_factory=list)
    ewallets: list[EwalletEvidence] = Field(default_factory=list)
    payment_keywords: list[str] = Field(default_factory=list)
    qris_detected: bool = False
    qris_surrounding_text: str = ""
    evidence_summary: str = ""
    confidence: float = Field(default=0, ge=0, le=1)


class AIWorkerSettings(BaseModel):
    """Environment-backed settings for AI worker execution."""

    redis_url: str = "redis://localhost:6379/0"
    api_url: str = "http://localhost:4000"
    internal_api_key: str = "dev-internal-key"
    llm_enabled: bool = False
    llm_provider: Literal["openai-compatible", "google"] = "openai-compatible"
    llm_api_base_url: str = "https://api.openai.com/v1"
    llm_api_key: str | None = None
    llm_model: str | None = None
    llm_timeout_seconds: int = Field(default=30, ge=5, le=180)

    model_config = ConfigDict(extra="ignore")

    @property
    def can_call_llm(self) -> bool:
        if not self.llm_enabled or not self.llm_model:
            return False
        if self.llm_provider == "google":
            return bool(self.llm_api_key)
        return True

    @classmethod
    def from_env(cls, env: dict[str, str]) -> "AIWorkerSettings":
        explicit_provider = env.get("LLM_PROVIDER", "").strip().lower()
        has_google_key = bool(
            env.get("GOOGLE_API_KEY")
            or env.get("GEMINI_API_KEY")
            or _looks_like_google_api_key(env.get("OPENAI_API_KEY"))
            or _looks_like_google_api_key(env.get("LLM_API_KEY"))
        )
        provider: Literal["openai-compatible", "google"] = (
            "google"
            if explicit_provider in {"google", "gemini"} or has_google_key
            else "openai-compatible"
        )
        default_base_url = (
            "https://generativelanguage.googleapis.com"
            if provider == "google"
            else "https://api.openai.com/v1"
        )
        env_base_url = (env.get("LLM_API_BASE_URL") or "").strip()
        if provider == "google" and "api.openai.com" in env_base_url:
            env_base_url = ""
        return cls(
            redis_url=env.get("REDIS_URL", "redis://localhost:6379/0"),
            api_url=env.get("API_URL", "http://localhost:4000"),
            internal_api_key=env.get("INTERNAL_API_KEY", "dev-internal-key"),
            llm_enabled=env.get("AI_LLM_ENABLED", "false").lower() == "true",
            llm_provider=provider,
            llm_api_base_url=(env_base_url or default_base_url).rstrip("/"),
            llm_api_key=env.get("GOOGLE_API_KEY")
            or env.get("GEMINI_API_KEY")
            or env.get("OPENAI_API_KEY")
            or env.get("LLM_API_KEY"),
            llm_model=env.get("LLM_MODEL") or None,
            llm_timeout_seconds=int(env.get("LLM_TIMEOUT_SECONDS", "30")),
        )


def _looks_like_google_api_key(value: str | None) -> bool:
    return bool(value and value.startswith("AIza"))


class ChatMessage(BaseModel):
    role: str
    content: str


class ChatCompletionRequest(BaseModel):
    model: str
    messages: list[ChatMessage]
    temperature: float = 0
    stream: bool = False
    response_format: dict[str, str] = Field(default_factory=lambda: {"type": "json_object"})


class ChatCompletionMessage(BaseModel):
    content: str | None = None


class ChatCompletionChoice(BaseModel):
    message: ChatCompletionMessage


class ChatCompletionResponse(BaseModel):
    choices: list[ChatCompletionChoice] = Field(default_factory=list)
    usage: dict[str, Any] = Field(default_factory=dict)
