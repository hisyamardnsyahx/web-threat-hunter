from __future__ import annotations

from datetime import datetime, timezone
from enum import Enum
from typing import Any, Literal
from urllib.parse import urlsplit, urlunsplit

from pydantic import AnyUrl, BaseModel, ConfigDict, Field, field_validator


class LinkType(str, Enum):
    """Known link categories discovered during a crawl."""

    login = "login"
    register = "register"
    deposit = "deposit"
    withdraw = "withdraw"
    contact = "contact"
    promo = "promo"
    internal = "internal"
    external = "external"
    unknown = "unknown"


class CrawlStatus(str, Enum):
    """Terminal status for a Browser Use crawl."""

    success = "success"
    partial_success = "partial_success"
    failed = "failed"
    blocked = "blocked"


class LinkMetadata(BaseModel):
    """Normalized link metadata returned by the browser agent."""

    text: str = ""
    href: str = ""
    type: LinkType = LinkType.unknown


class FormFieldMetadata(BaseModel):
    """Non-sensitive form field metadata."""

    name: str = ""
    input_type: str = ""
    label: str = ""
    required: bool = False


class FormMetadata(BaseModel):
    """Form metadata without entered values or credentials."""

    name: str = ""
    action: str = ""
    method: str = ""
    fields: list[FormFieldMetadata] = Field(default_factory=list)


class PaymentAccountMetadata(BaseModel):
    """Structured payment destination metadata observed during a crawl."""

    method: str = ""
    bank_name: str = ""
    account_number: str = ""
    account_holder: str = ""
    raw_text: str = ""


class SiteInformation(BaseModel):
    target_url: str | None = None
    final_url: str | None = None
    page_title: str | None = None
    timestamp: str | None = None


class Registration(BaseModel):
    available: bool = False
    status: str | None = None
    registration_url: str | None = None
    notes: str | None = None


class SyntheticAccount(BaseModel):
    created: bool = False
    full_name: str | None = None
    username: str | None = None
    email: str | None = None
    phone: str | None = None


class Verification(BaseModel):
    required: bool = False
    types: list[str] = Field(default_factory=list)
    notes: str | None = None


class Login(BaseModel):
    success: bool = False
    dashboard_url: str | None = None
    notes: str | None = None


class DepositPage(BaseModel):
    url: str | None = None
    accessible: bool = False
    notes: str | None = None


class PaymentMethod(BaseModel):
    method_name: str | None = None
    provider_name: str | None = None
    active_status: str | None = None
    currency: str | None = None
    minimum_amount: str | None = None
    maximum_amount: str | None = None
    fee: str | None = None


class PaymentDestination(BaseModel):
    method: str | None = None
    provider: str | None = None
    recipient_name: str | None = None
    account_or_wallet: str | None = None
    additional_details: dict[str, Any] = Field(default_factory=dict)


class QRCode(BaseModel):
    merchant_name: str | None = None
    merchant_id: str | None = None
    image_url: str | None = None
    qr_payload: str | None = None
    visible_details: str | None = None


class Findings(BaseModel):
    payment_methods_found: list[str] = Field(default_factory=list)
    payment_destinations_found: list[str] = Field(default_factory=list)
    summary: str | None = None


class PaymentReconReport(BaseModel):
    site_information: SiteInformation = Field(default_factory=SiteInformation)
    registration: Registration = Field(default_factory=Registration)
    synthetic_account: SyntheticAccount = Field(default_factory=SyntheticAccount)
    verification: Verification = Field(default_factory=Verification)
    login: Login = Field(default_factory=Login)
    deposit_pages: list[DepositPage] = Field(default_factory=list)
    payment_methods: list[PaymentMethod] = Field(default_factory=list)
    payment_destinations: list[PaymentDestination] = Field(default_factory=list)
    qr_codes: list[QRCode] = Field(default_factory=list)
    verification_requirements: list[str] = Field(default_factory=list)
    limitations: list[str] = Field(default_factory=list)
    findings: Findings = Field(default_factory=Findings)


class CrawlJob(BaseModel):
    """Queue payload for a Browser Use crawl job."""

    investigation_id: str = Field(alias="investigationId")
    target_id: str = Field(alias="targetId")
    url: AnyUrl
    depth: int = Field(default=1, ge=0, le=5)
    crawl_intent: str = Field(default="unknown", alias="crawlIntent")

    model_config = ConfigDict(populate_by_name=True)

    @field_validator("url")
    @classmethod
    def only_http_urls(cls, value: AnyUrl) -> AnyUrl:
        if value.scheme not in {"http", "https"}:
            raise ValueError("Only http and https URLs can be crawled")
        return value


class CrawlResult(BaseModel):
    """Structured output requested from Browser Use."""

    url: str = ""
    final_url: str = ""
    status: CrawlStatus = CrawlStatus.failed
    title: str = ""
    meta_description: str = ""
    visible_text: str = ""
    links: list[LinkMetadata] = Field(default_factory=list)
    buttons: list[str] = Field(default_factory=list)
    forms: list[FormMetadata] = Field(default_factory=list)
    payment_indicators: list[str] = Field(default_factory=list)
    payment_accounts: list[PaymentAccountMetadata] = Field(default_factory=list)
    gambling_indicators: list[str] = Field(default_factory=list)
    screenshot_path: str = ""
    error: str = ""


class AgentEvent(BaseModel):
    """Agent event payload sent to the API audit/event stream."""

    investigation_id: str
    target_id: str | None = None
    crawled_page_id: str | None = None
    agent_id: str = "browser-agent"
    agent_name: str = "Browser Agent"
    channel: Literal["search", "browser", "scrape", "classify", "extract", "report", "system"]
    event_type: Literal[
        "started",
        "progress",
        "navigation",
        "browser_action",
        "discovered",
        "rejected",
        "extracted",
        "classified",
        "screenshot_captured",
        "completed",
        "failed",
    ]
    message: str
    metadata: dict[str, Any] = Field(default_factory=dict)
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class BrowserWorkerSettings(BaseModel):
    """Environment-backed settings for Browser Use worker execution."""

    browser_use_mode: Literal["local", "cloud", "auto"] = "local"
    browser_use_api_key: str | None = None
    browser_llm_provider: Literal["browser-use", "google", "openai-compatible"] = "browser-use"
    browser_llm_model: str | None = None
    browser_llm_api_key: str | None = None
    browser_llm_api_base_url: str = "https://api.openai.com/v1"
    browser_headless: bool = False
    browser_timeout_seconds: int = Field(default=30, ge=5, le=300)
    browser_max_steps: int = Field(default=60, ge=5, le=500)
    browser_screenshot_bucket: str = "evidence-screenshots"
    redis_url: str = "redis://localhost:6379/0"
    api_url: str = "http://localhost:4000"
    internal_api_key: str = "dev-internal-key"
    s3_endpoint: str | None = None
    s3_access_key: str | None = None
    s3_secret_key: str | None = None
    s3_region: str = "us-east-1"
    local_screenshot_dir: str = "screenshots"

    @classmethod
    def from_env(cls, env: dict[str, str]) -> "BrowserWorkerSettings":
        llm_provider = env.get("BROWSER_LLM_PROVIDER", env.get("LLM_PROVIDER", "")).strip().lower()
        use_google_llm = llm_provider in {"google", "gemini"}
        use_openai_compatible_llm = llm_provider in {"openai-compatible", "openai"}
        google_key = (
            env.get("GOOGLE_API_KEY")
            or env.get("GEMINI_API_KEY")
            or (
                env.get("OPENAI_API_KEY")
                if _looks_like_google_api_key(env.get("OPENAI_API_KEY"))
                else None
            )
            or (
                env.get("LLM_API_KEY")
                if _looks_like_google_api_key(env.get("LLM_API_KEY"))
                else None
            )
        )
        openai_compatible_key = (
            env.get("BROWSER_LLM_API_KEY") or env.get("OPENAI_API_KEY") or env.get("LLM_API_KEY")
        )
        default_base_url = (
            "https://generativelanguage.googleapis.com"
            if use_google_llm
            else "https://api.openai.com/v1"
        )
        browser_llm_api_base_url = _docker_safe_localhost_url(
            (
                env.get("BROWSER_LLM_API_BASE_URL")
                or env.get("LLM_API_BASE_URL")
                or default_base_url
            ).rstrip("/"),
            env,
        )
        return cls(
            browser_use_mode=(
                env.get("BROWSER_USE_MODE")
                if env.get("BROWSER_USE_MODE") in {"local", "cloud", "auto"}
                else "local"
            ),
            browser_use_api_key=env.get("BROWSER_USE_API_KEY") or None,
            browser_llm_provider=(
                "google"
                if use_google_llm
                else "openai-compatible"
                if use_openai_compatible_llm
                else "browser-use"
            ),
            browser_llm_model=env.get("BROWSER_LLM_MODEL") or env.get("LLM_MODEL") or None,
            browser_llm_api_key=(
                google_key
                if use_google_llm
                else openai_compatible_key
                if use_openai_compatible_llm
                else None
            ),
            browser_llm_api_base_url=browser_llm_api_base_url,
            browser_headless=env.get("BROWSER_HEADLESS", "false").lower() == "true",
            browser_timeout_seconds=int(env.get("BROWSER_TIMEOUT_SECONDS", "30")),
            browser_max_steps=int(env.get("BROWSER_MAX_STEPS", "60")),
            browser_screenshot_bucket=env.get("BROWSER_SCREENSHOT_BUCKET", "evidence-screenshots"),
            redis_url=env.get("REDIS_URL", "redis://localhost:6379/0"),
            api_url=env.get("API_URL", "http://localhost:4000"),
            internal_api_key=env.get("INTERNAL_API_KEY", "dev-internal-key"),
            s3_endpoint=env.get("S3_ENDPOINT"),
            s3_access_key=env.get("S3_ACCESS_KEY"),
            s3_secret_key=env.get("S3_SECRET_KEY"),
            s3_region=env.get("S3_REGION", "us-east-1"),
            local_screenshot_dir=env.get("LOCAL_SCREENSHOT_DIR", "screenshots"),
        )


def _looks_like_google_api_key(value: str | None) -> bool:
    return bool(value and value.startswith("AIza"))


def _docker_safe_localhost_url(url: str, env: dict[str, str]) -> str:
    """Map host-local LLM gateways correctly when this worker runs in Docker Compose."""

    api_url = env.get("API_URL", "")
    if "://api:" not in api_url and not api_url.startswith("http://api"):
        return url
    parsed = urlsplit(url)
    if parsed.hostname not in {"localhost", "127.0.0.1"}:
        return url
    port = f":{parsed.port}" if parsed.port else ""
    credentials = ""
    if parsed.username:
        credentials = parsed.username
        if parsed.password:
            credentials += f":{parsed.password}"
        credentials += "@"
    netloc = f"{credentials}host.docker.internal{port}"
    return urlunsplit((parsed.scheme, netloc, parsed.path, parsed.query, parsed.fragment))
