import pytest

from judolhunter_browser_worker.url_guard import UnsafeUrlError, validate_public_url
from judolhunter_browser_worker.schemas import BrowserWorkerSettings


@pytest.mark.parametrize(
    "url",
    [
        "http://localhost",
        "http://127.0.0.1",
        "http://0.0.0.0",
        "http://169.254.169.254/latest/meta-data",
        "ftp://example.com/file",
    ],
)
def test_url_guard_blocks_unsafe_urls(url: str) -> None:
    with pytest.raises(UnsafeUrlError):
        validate_public_url(url, resolve=False)


def test_url_guard_allows_public_http_shape_without_dns() -> None:
    result = validate_public_url("https://example.com/path#section", resolve=False)
    assert result.normalized_url == "https://example.com/path"
    assert result.hostname == "example.com"


def test_browser_worker_settings_reads_internal_api_key() -> None:
    settings = BrowserWorkerSettings.from_env({"INTERNAL_API_KEY": "secret-worker-key"})
    assert settings.internal_api_key == "secret-worker-key"


def test_browser_worker_settings_selects_google_llm_when_google_key_is_configured() -> None:
    settings = BrowserWorkerSettings.from_env(
        {
            "GOOGLE_API_KEY": "test-google-key",
            "LLM_PROVIDER": "google",
            "LLM_MODEL": "gemini-test-model",
        }
    )

    assert settings.browser_llm_provider == "google"
    assert settings.browser_llm_model == "gemini-test-model"
    assert settings.browser_llm_api_key == "test-google-key"


def test_browser_worker_settings_defaults_to_chat_browser_use_for_misnamed_google_key() -> None:
    settings = BrowserWorkerSettings.from_env({"OPENAI_API_KEY": "AIza-test-google-key"})

    assert settings.browser_llm_provider == "browser-use"
    assert settings.browser_llm_api_key is None


def test_browser_worker_settings_uses_shared_openai_compatible_env_without_api_key() -> None:
    settings = BrowserWorkerSettings.from_env(
        {
            "LLM_PROVIDER": "openai-compatible",
            "LLM_API_BASE_URL": "http://localhost:20128/v1",
            "LLM_MODEL": "gh/gemini-3-flash-preview",
        }
    )

    assert settings.browser_llm_provider == "openai-compatible"
    assert settings.browser_llm_api_key is None
    assert settings.browser_llm_api_base_url == "http://localhost:20128/v1"
    assert settings.browser_llm_model == "gh/gemini-3-flash-preview"


def test_browser_worker_settings_reads_max_steps_without_domain_page_limit() -> None:
    settings = BrowserWorkerSettings.from_env({"BROWSER_MAX_STEPS": "25"})

    assert settings.browser_max_steps == 25
    assert not hasattr(settings, "browser_max_pages_per_domain")


def test_browser_worker_settings_supports_auto_browser_use_mode() -> None:
    settings = BrowserWorkerSettings.from_env(
        {"BROWSER_USE_MODE": "auto", "BROWSER_USE_API_KEY": "test-browser-use-key"}
    )

    assert settings.browser_use_mode == "auto"
    assert settings.browser_use_api_key == "test-browser-use-key"
