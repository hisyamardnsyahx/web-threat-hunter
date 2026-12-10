import asyncio

from judolhunter_ai_worker.classifier import classify_page
from judolhunter_ai_worker.classifier import classify_page_with_llm
from judolhunter_ai_worker.evidence_extractor import extract_payment_evidence
from judolhunter_ai_worker.evidence_extractor import extract_payment_evidence_with_llm
from judolhunter_ai_worker.llm_client import _google_response_text
from judolhunter_ai_worker.prompts import build_classification_system_prompt, build_extraction_system_prompt
from judolhunter_ai_worker.schemas import AIWorkerSettings


def test_extract_payment_evidence_detects_phone_bank_and_qris() -> None:
    text = """
    Hubungi admin WhatsApp 0878-6403-0407.
    Deposit QRIS tersedia. Transfer BCA 1234567890 a/n PT CONTOH DIGITAL.
    Bisa juga via DANA dan OVO.
    """
    result = extract_payment_evidence("https://example.com", text)

    assert result.qris_detected is True
    assert result.phone_numbers[0].number == "+6287864030407"
    assert result.bank_accounts[0].bank_name == "BCA"
    assert result.bank_accounts[0].account_number == "1234567890"
    assert {item.provider for item in result.ewallets} >= {"DANA", "OVO"}
    assert "Deposit QRIS tersedia" in result.qris_surrounding_text
    assert result.confidence > 0.7


def test_extract_payment_evidence_detects_indonesian_bank_aliases() -> None:
    text = """
    Deposit transfer BSI 7777888899 a/n PT AMAN.
    Transfer OCBC NISP 123456789012 a/n PT AMAN.
    Rekening Bank Jago 998877665544 a/n PT AMAN.
    Nomor rekening Bank Jatim 112233445566 a/n PT AMAN.
    Transfer Bank Aceh Syariah 223344556677 a/n PT AMAN.
    Rekening BPD DIY 334455667788 a/n PT AMAN.
    """

    result = extract_payment_evidence("https://example.com/deposit", text)
    by_account = {item.account_number: item.bank_name for item in result.bank_accounts}

    assert by_account["7777888899"] == "BSI"
    assert by_account["123456789012"] == "OCBC NISP"
    assert by_account["998877665544"] == "BANK JAGO"
    assert by_account["112233445566"] == "BANK JATIM"
    assert by_account["223344556677"] == "BANK ACEH SYARIAH"
    assert by_account["334455667788"] == "BANK DIY"


def test_extract_payment_evidence_ai_falls_back_without_llm_config() -> None:
    settings = AIWorkerSettings(llm_enabled=True)
    result = asyncio.run(
        extract_payment_evidence_with_llm(
            "https://example.com",
            "Deposit QRIS via WhatsApp 087864030407",
            settings,
        )
    )

    assert result.qris_detected is True
    assert result.phone_numbers[0].number == "+6287864030407"


def test_classify_page_ai_falls_back_without_llm_config() -> None:
    settings = AIWorkerSettings(llm_enabled=True)
    result = asyncio.run(
        classify_page_with_llm(
            settings=settings,
            url="https://example.com",
            title="Slot bonus new member",
            meta_description="Deposit qris",
            visible_text="Daftar slot deposit qris via admin whatsapp",
            links=[],
            buttons=["Daftar", "Deposit"],
            payment_indicators=["qris", "deposit"],
            gambling_indicators=["slot"],
        )
    )

    assert result.is_gambling_related is True
    assert result.risk_level.value in {"medium", "high", "critical"}


def test_classify_page_suppresses_article_or_backlink_false_positive() -> None:
    result = classify_page(
        url="https://example.com/artikel-backlink-judi-online",
        title="Artikel backlink tentang judi online",
        meta_description="Berita SEO backlink slot online",
        visible_text="Artikel ini membahas backlink dan berita judi online tanpa halaman daftar, login, deposit, atau pembayaran.",
        links=[],
        buttons=[],
        payment_indicators=[],
        gambling_indicators=["slot"],
    )

    assert result.is_gambling_related is False
    assert result.label == "non_gambling"
    assert result.false_positive_risk.startswith("High")


def test_classify_page_suppresses_backlink_article_with_external_cta_links() -> None:
    result = classify_page(
        url="https://news.example.com/artikel-backlink-slot",
        title="Review backlink slot gacor",
        meta_description="Artikel SEO membahas deposit qris",
        visible_text="Artikel backlink ini membahas slot, deposit qris, dan daftar situs populer.",
        links=[
            {"text": "Daftar Slot", "href": "https://target-slot.example/register", "type": "register"},
            {"text": "Deposit QRIS", "href": "https://target-slot.example/deposit", "type": "deposit"},
        ],
        buttons=[],
        payment_indicators=["deposit", "qris"],
        gambling_indicators=["slot"],
    )

    assert result.is_gambling_related is False
    assert result.label == "non_gambling"
    assert result.false_positive_risk.startswith("High")


def test_classify_page_accepts_operational_same_domain_flow() -> None:
    result = classify_page(
        url="https://target-slot.example/home",
        title="Slot bonus new member",
        meta_description="Deposit qris cepat",
        visible_text="Daftar slot deposit qris via admin.",
        links=[
            {"text": "Daftar", "href": "/register", "type": "register"},
            {"text": "Deposit", "href": "/deposit", "type": "deposit"},
        ],
        buttons=[],
        payment_indicators=["deposit", "qris"],
        gambling_indicators=["slot"],
    )

    assert result.is_gambling_related is True
    assert result.label in {"possible_gambling", "suspected_gambling", "confirmed_gambling_indicator"}


def test_classify_page_accepts_non_article_landing_with_external_operational_cta() -> None:
    result = classify_page(
        url="https://depoqris.example/",
        title="Situs Deposit QRIS Slot Minimal 5K",
        meta_description="Deposit qris cepat",
        visible_text="Daftar sekarang. Deposit QRIS mudah via DANA OVO GoPay untuk permainan slot.",
        links=[
            {
                "text": "DAFTAR SEKARANG",
                "href": "https://situs-deposit-qris.example/register",
                "type": "register",
            }
        ],
        buttons=[],
        payment_indicators=["deposit", "qris", "dana", "ovo", "gopay"],
        gambling_indicators=["slot", "daftar"],
    )

    assert result.is_gambling_related is True
    assert result.label in {"possible_gambling", "suspected_gambling", "confirmed_gambling_indicator"}

def test_classify_page_accepts_authenticated_deposit_page_without_nav_links() -> None:
    result = classify_page(
        url="https://spotgamesense.example/desktop/deposit",
        title="Spot game deposit",
        meta_description="",
        visible_text=(
            "Registration and authenticated deposit access succeeded. "
            "The first deposit page displays QRIS, Virtual Acc, Bank, E-Money, and Pulsa "
            "with IDR limits Min 20,000.00 and Max 10,000,000.00."
        ),
        links=[],
        buttons=[],
        payment_indicators=["bank", "e-money", "pulsa", "qris", "virtual acc"],
        gambling_indicators=["slot"],
        exa_context="Pusat PG agen slot PGSOFT Indonesia",
    )

    assert result.is_gambling_related is True
    assert result.label in {"suspected_gambling", "confirmed_gambling_indicator"}


def test_extract_payment_evidence_ignores_generic_article_numbers_and_qris_mentions() -> None:
    text = """
    Artikel backlink judi online menyebut QRIS sebagai tren pembayaran.
    Hubungi redaksi 0878-6403-0407 untuk koreksi berita.
    Statistik kunjungan 1234567890 kali dibaca.
    """
    result = extract_payment_evidence("https://example.com/artikel", text)

    assert result.qris_detected is False
    assert result.phone_numbers == []
    assert result.bank_accounts == []


def test_extract_payment_evidence_ignores_transaction_history_dates_as_accounts() -> None:
    text = """
    Setoran Terakhir ****** Deposit, 2025-11-22 20:34 IDR 250K.
    wen********** Withdraw, 2025-11-22 18:53 IDR 200K.
    PUSATGAME Situs Slot Gacor Deposit QRIS 10K.
    """
    result = extract_payment_evidence("https://example.com/deposit", text)

    assert result.qris_detected is True
    assert result.bank_accounts == []


def test_ai_settings_prefer_google_provider_when_google_key_is_configured() -> None:
    settings = AIWorkerSettings.from_env(
        {
            "AI_LLM_ENABLED": "true",
            "GOOGLE_API_KEY": "test-google-key",
            "LLM_MODEL": "gemini-test-model",
        }
    )

    assert settings.can_call_llm is True
    assert settings.llm_provider == "google"
    assert settings.llm_api_key == "test-google-key"
    assert settings.llm_api_base_url == "https://generativelanguage.googleapis.com"
    assert settings.llm_model == "gemini-test-model"


def test_ai_settings_select_google_from_misnamed_google_key() -> None:
    settings = AIWorkerSettings.from_env(
        {
            "AI_LLM_ENABLED": "true",
            "OPENAI_API_KEY": "AIza-test-google-key",
            "LLM_API_BASE_URL": "https://api.openai.com/v1",
            "LLM_MODEL": "gemini-test-model",
        }
    )

    assert settings.can_call_llm is True
    assert settings.llm_provider == "google"
    assert settings.llm_api_key == "AIza-test-google-key"
    assert settings.llm_api_base_url == "https://generativelanguage.googleapis.com"


def test_ai_settings_allow_openai_compatible_without_api_key() -> None:
    settings = AIWorkerSettings.from_env(
        {
            "AI_LLM_ENABLED": "true",
            "LLM_PROVIDER": "openai-compatible",
            "LLM_API_BASE_URL": "http://localhost:20128/v1",
            "LLM_MODEL": "gh/gemini-3-flash-preview",
        }
    )

    assert settings.can_call_llm is True
    assert settings.llm_provider == "openai-compatible"
    assert settings.llm_api_key is None
    assert settings.llm_api_base_url == "http://localhost:20128/v1"
    assert settings.llm_model == "gh/gemini-3-flash-preview"


def test_google_response_text_extracts_candidate_parts() -> None:
    payload = {
        "candidates": [
            {
                "content": {
                    "parts": [
                        {"text": '{"qris_detected": true, '},
                        {"text": '"confidence": 0.8}'},
                    ]
                }
            }
        ]
    }

    assert _google_response_text(payload) == '{"qris_detected": true, "confidence": 0.8}'
