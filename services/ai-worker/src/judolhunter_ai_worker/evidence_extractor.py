from __future__ import annotations

import json
import re

from .llm_client import LLMJsonClient
from .prompts import build_extraction_system_prompt
from .schemas import AIWorkerSettings, BankAccountEvidence, EwalletEvidence, PaymentEvidenceResult, PhoneEvidence

BANK_ALIASES = {
    "BCA": ("BCA", "BANK CENTRAL ASIA"),
    "BRI": ("BRI", "BANK RAKYAT INDONESIA"),
    "BNI": ("BNI", "BANK NEGARA INDONESIA"),
    "MANDIRI": ("MANDIRI", "BANK MANDIRI"),
    "BTN": ("BTN", "BANK TABUNGAN NEGARA"),
    "BSI": ("BSI", "BANK SYARIAH INDONESIA"),
    "CIMB NIAGA": ("CIMB", "CIMB NIAGA", "BANK CIMB NIAGA"),
    "DANAMON": ("DANAMON", "BANK DANAMON"),
    "PERMATA": ("PERMATA", "BANK PERMATA"),
    "MAYBANK": ("MAYBANK", "BANK MAYBANK INDONESIA", "BII"),
    "OCBC NISP": ("OCBC", "OCBC NISP", "BANK OCBC NISP"),
    "PANIN": ("PANIN", "BANK PANIN"),
    "MEGA": ("MEGA", "BANK MEGA"),
    "SINARMAS": ("SINARMAS", "BANK SINARMAS"),
    "UOB": ("UOB", "BANK UOB INDONESIA"),
    "HSBC": ("HSBC", "BANK HSBC INDONESIA"),
    "STANDARD CHARTERED": ("STANDARD CHARTERED", "STANCHART"),
    "CITIBANK": ("CITIBANK", "CITI"),
    "DBS": ("DBS", "BANK DBS INDONESIA"),
    "BTPN": ("BTPN", "BANK BTPN"),
    "BTPN SYARIAH": ("BTPN SYARIAH", "BANK BTPN SYARIAH"),
    "JENIUS": ("JENIUS",),
    "BANK JAGO": ("BANK JAGO", "JAGO"),
    "SEABANK": ("SEABANK", "BANK SEABANK INDONESIA"),
    "BANK NEO COMMERCE": ("BANK NEO COMMERCE", "BANK NEO", "NEOBANK", "BNC"),
    "ALLO BANK": ("ALLO BANK", "BANK ALLO"),
    "BANK RAYA": ("BANK RAYA", "BRI AGRO", "BANK BRI AGRO"),
    "BANK ALADIN SYARIAH": ("BANK ALADIN SYARIAH", "BANK ALADIN", "ALADIN SYARIAH"),
    "BANK MUAMALAT": ("BANK MUAMALAT", "MUAMALAT"),
    "BCA SYARIAH": ("BCA SYARIAH", "BANK BCA SYARIAH"),
    "BANK MEGA SYARIAH": ("BANK MEGA SYARIAH", "MEGA SYARIAH"),
    "PANIN DUBAI SYARIAH": ("PANIN DUBAI SYARIAH", "BANK PANIN DUBAI SYARIAH"),
    "KB BUKOPIN": ("KB BUKOPIN", "BANK BUKOPIN", "BUKOPIN", "KB BANK"),
    "KEB HANA": ("KEB HANA", "BANK KEB HANA", "HANA BANK"),
    "WOORI SAUDARA": ("WOORI SAUDARA", "BANK WOORI SAUDARA", "BWS"),
    "MNC BANK": ("MNC BANK", "BANK MNC"),
    "NOBU BANK": ("NOBU BANK", "BANK NATIONALNOBU", "NOBU"),
    "QNB": ("QNB", "BANK QNB INDONESIA"),
    "ICBC": ("ICBC", "BANK ICBC INDONESIA"),
    "CCB INDONESIA": ("CCB INDONESIA", "BANK CCB INDONESIA", "CHINA CONSTRUCTION BANK"),
    "COMMONWEALTH": ("COMMONWEALTH", "BANK COMMONWEALTH"),
    "MAYAPADA": ("MAYAPADA", "BANK MAYAPADA"),
    "MASPION": ("MASPION", "BANK MASPION"),
    "GANESHA": ("GANESHA", "BANK GANESHA"),
    "BANK INDEX": ("BANK INDEX",),
    "BANK CAPITAL": ("BANK CAPITAL",),
    "BANK VICTORIA": ("BANK VICTORIA",),
    "ARTHA GRAHA": ("ARTHA GRAHA", "BANK ARTHA GRAHA"),
    "BUMI ARTA": ("BUMI ARTA", "BANK BUMI ARTA"),
    "MESTIKA": ("MESTIKA", "BANK MESTIKA"),
    "BANK JASA JAKARTA": ("BANK JASA JAKARTA",),
    "BANK MULTIARTA SENTOSA": ("BANK MULTIARTA SENTOSA", "BANK MAS"),
    "BANK SAHABAT SAMPOERNA": ("BANK SAHABAT SAMPOERNA", "BANK SAMPOERNA"),
    "AMAR BANK": ("AMAR BANK", "BANK AMAR"),
    "OKE BANK": ("OKE BANK", "BANK OKE INDONESIA"),
    "SHINHAN": ("SHINHAN", "BANK SHINHAN"),
    "RESONA PERDANIA": ("RESONA PERDANIA", "BANK RESONA PERDANIA"),
    "SBI INDONESIA": ("SBI INDONESIA", "BANK SBI INDONESIA"),
    "SUPERBANK": ("SUPERBANK", "BANK FAMA"),
    "BANK ACEH": ("BANK ACEH",),
    "BANK ACEH SYARIAH": ("BANK ACEH SYARIAH",),
    "BANK SUMUT": ("BANK SUMUT",),
    "BANK NAGARI": ("BANK NAGARI",),
    "BANK RIAU KEPRI": ("BANK RIAU KEPRI",),
    "BRK SYARIAH": ("BRK SYARIAH", "BANK RIAU KEPRI SYARIAH"),
    "BANK JAMBI": ("BANK JAMBI",),
    "BANK BENGKULU": ("BANK BENGKULU",),
    "BANK SUMSEL BABEL": ("BANK SUMSEL BABEL",),
    "BANK LAMPUNG": ("BANK LAMPUNG",),
    "BANK DKI": ("BANK DKI",),
    "BANK BJB": ("BANK BJB", "BJB", "BANK JABAR BANTEN"),
    "BANK JATENG": ("BANK JATENG",),
    "BANK JATIM": ("BANK JATIM",),
    "BANK DIY": ("BANK DIY", "BPD DIY"),
    "BANK BANTEN": ("BANK BANTEN",),
    "BANK BALI": ("BANK BALI",),
    "BANK NTB": ("BANK NTB",),
    "BANK NTB SYARIAH": ("BANK NTB SYARIAH",),
    "BANK NTT": ("BANK NTT",),
    "BANK KALBAR": ("BANK KALBAR",),
    "BANK KALTENG": ("BANK KALTENG",),
    "BANK KALSEL": ("BANK KALSEL",),
    "BANK KALTIMTARA": ("BANK KALTIMTARA", "BANK KALTIM"),
    "BANK SULSELBAR": ("BANK SULSELBAR", "BANK SULSEL"),
    "BANK SULTRA": ("BANK SULTRA",),
    "BANK SULTENG": ("BANK SULTENG",),
    "BANK SULUTGO": ("BANK SULUTGO",),
    "BANK MALUKU MALUT": ("BANK MALUKU MALUT",),
    "BANK PAPUA": ("BANK PAPUA",),
}
_BANK_ALIAS_PATTERNS = tuple(
    (
        canonical,
        re.compile(r"(?<![A-Z0-9])" + re.escape(alias).replace(r"\ ", r"\s+") + r"(?![A-Z0-9])", re.I),
    )
    for canonical, alias in sorted(
        ((canonical, alias) for canonical, aliases in BANK_ALIASES.items() for alias in aliases),
        key=lambda item: len(item[1]),
        reverse=True,
    )
)
EWALLETS = ("DANA", "OVO", "GOPAY", "SHOPEEPAY", "LINKAJA")
PAYMENT_KEYWORDS = (
    "deposit",
    "transfer",
    "rekening",
    "qris",
    "admin",
    "whatsapp",
    "withdraw",
    "wd",
    "depo",
)
FINANCIAL_CONTEXT_KEYWORDS = (
    "deposit",
    "depo",
    "transfer",
    "rekening",
    "qris",
    "scan",
    "bayar",
    "admin",
    "whatsapp",
    "wa",
    "wd",
    "withdraw",
)
NON_DEPOSIT_CONTEXT_KEYWORDS = (
    "artikel",
    "article",
    "berita",
    "news",
    "blog",
    "backlink",
    "seo",
    "redaksi",
    "editor",
    "statistik",
    "kunjungan",
    "dibaca",
)

PHONE_RE = re.compile(r"(?<!\d)(?:\+?62|0)8[1-9][\d\s().-]{6,16}\d")
ACCOUNT_RE = re.compile(r"(?<!\d)(\d[\d\s.-]{6,24}\d)(?!\d)")


def extract_payment_evidence(url: str, visible_text: str) -> PaymentEvidenceResult:
    """Extract payment and contact evidence with deterministic regex rules."""

    normalized_text = visible_text or ""
    upper_text = normalized_text.upper()
    phones = _extract_phones(normalized_text)
    accounts = _extract_accounts(normalized_text, phones)
    ewallets = _extract_ewallets(normalized_text, upper_text)
    payment_keywords = [keyword for keyword in PAYMENT_KEYWORDS if keyword in normalized_text.lower()]
    qris_context = _qris_deposit_context(normalized_text, upper_text)
    qris_detected = bool(qris_context)

    confidence = 0.0
    if phones:
        confidence += 0.25
    if accounts:
        confidence += 0.25
    if ewallets:
        confidence += 0.2
    if qris_detected:
        confidence += 0.15
    if payment_keywords:
        confidence += 0.15

    summary_bits = []
    if accounts:
        summary_bits.append(f"{len(accounts)} bank-account candidate(s)")
    if phones:
        summary_bits.append(f"{len(phones)} phone/WhatsApp candidate(s)")
    if ewallets:
        summary_bits.append(f"{len(ewallets)} e-wallet indicator(s)")
    if qris_detected:
        summary_bits.append("QRIS indicator")

    return PaymentEvidenceResult(
        bank_accounts=accounts,
        phone_numbers=phones,
        ewallets=ewallets,
        payment_keywords=payment_keywords,
        qris_detected=qris_detected,
        qris_surrounding_text=qris_context,
        evidence_summary=f"{url}: " + ", ".join(summary_bits) if summary_bits else f"{url}: no payment evidence detected",
        confidence=min(confidence, 0.98),
    )


async def extract_payment_evidence_with_llm(
    url: str,
    visible_text: str,
    settings: AIWorkerSettings,
) -> PaymentEvidenceResult:
    """Extract payment evidence with an LLM when configured, otherwise use deterministic rules."""

    fallback = extract_payment_evidence(url, visible_text)
    client = LLMJsonClient(settings)
    result = await client.complete_json(
        system_prompt=build_extraction_system_prompt(),
        user_prompt=json.dumps(
            {
                "task": "Extract only evidence visible in the supplied text.",
                "required_schema": PaymentEvidenceResult.model_json_schema(),
                "url": url,
                "visible_text": visible_text[:7000],
                "deterministic_baseline": fallback.model_dump(mode="json"),
            },
            ensure_ascii=False,
        ),
        output_model=PaymentEvidenceResult,
    )
    return result or fallback


def _extract_phones(text: str) -> list[PhoneEvidence]:
    records: list[PhoneEvidence] = []
    seen: set[str] = set()
    for match in PHONE_RE.finditer(text):
        raw = match.group(0)
        normalized = _digits(raw)
        if normalized.startswith("0"):
            normalized = "62" + normalized[1:]
        if normalized in seen:
            continue
        surrounding = _surrounding_text(text, match.start(), match.end())
        if not _has_financial_context(surrounding):
            continue
        seen.add(normalized)
        records.append(
            PhoneEvidence(
                number=f"+{normalized}",
                type="whatsapp" if "whatsapp" in surrounding.lower() or "wa" in surrounding.lower() else "phone",
                surrounding_text=surrounding,
                confidence=0.86,
            )
        )
    return records


def _extract_accounts(text: str, phones: list[PhoneEvidence]) -> list[BankAccountEvidence]:
    phone_digits = set()
    for phone in phones:
        digits = _digits(phone.number)
        phone_digits.add(digits)
        if digits.startswith("62"):
            phone_digits.add("0" + digits[2:])
    records: list[BankAccountEvidence] = []
    seen: set[str] = set()
    for match in ACCOUNT_RE.finditer(text):
        digits = _digits(match.group(1))
        if not 8 <= len(digits) <= 20 or digits in seen or digits in phone_digits:
            continue
        surrounding = _surrounding_text(text, match.start(), match.end())
        if not _has_financial_context(surrounding):
            continue
        bank_name = _detect_bank_name(text, match.start(), match.end())
        if _is_transaction_history_number(match.group(1), digits, surrounding):
            continue
        if not bank_name and not _has_account_context(surrounding):
            continue
        seen.add(digits)
        records.append(
            BankAccountEvidence(
                bank_name=bank_name,
                account_number=digits,
                account_holder=_extract_account_holder(surrounding),
                surrounding_text=surrounding,
                confidence=0.78 if bank_name else 0.62,
            )
        )
    return records


def _extract_ewallets(text: str, upper_text: str) -> list[EwalletEvidence]:
    records: list[EwalletEvidence] = []
    for provider in EWALLETS:
        if provider not in upper_text:
            continue
        index = upper_text.index(provider)
        surrounding_text = _surrounding_text(text, index, index + len(provider))
        if not _has_financial_context(surrounding_text):
            continue
        identifier = _extract_ewallet_identifier(provider, surrounding_text)
        records.append(
            EwalletEvidence(
                provider=provider,
                identifier=identifier,
                surrounding_text=surrounding_text,
                confidence=0.72,
            )
        )
    return records


def _detect_bank_name(text: str, start: int, end: int) -> str:
    window_start = max(0, start - 80)
    window_end = min(len(text), end + 50)
    window = text[window_start:window_end]
    best: tuple[int, int, str] | None = None
    for canonical, pattern in _BANK_ALIAS_PATTERNS:
        for match in pattern.finditer(window):
            alias_start = window_start + match.start()
            alias_end = window_start + match.end()
            if alias_end <= start:
                distance = start - alias_end
            elif alias_start >= end:
                distance = alias_start - end + 20
            else:
                distance = 0
            candidate = (distance, -(alias_end - alias_start), canonical)
            if best is None or candidate < best:
                best = candidate
    return best[2] if best else ""


def _qris_deposit_context(text: str, upper_text: str) -> str:
    for match in re.finditer("QRIS", upper_text):
        surrounding = _surrounding_text(text, match.start(), match.end(), radius=120)
        if _has_financial_context(surrounding):
            return surrounding
    return ""


def _has_financial_context(text: str) -> bool:
    lowered = text.lower()
    if any(keyword in lowered for keyword in NON_DEPOSIT_CONTEXT_KEYWORDS):
        return False
    return any(keyword in lowered for keyword in FINANCIAL_CONTEXT_KEYWORDS)


def _extract_account_holder(surrounding: str) -> str:
    match = re.search(r"(?:a/?n|atas nama|nama)\s*[:\-]?\s*([A-Z][A-Z\s'.]{2,40})", surrounding, re.I)
    return match.group(1).strip() if match else ""


def _has_account_context(surrounding: str) -> bool:
    lowered = surrounding.lower()
    return any(
        keyword in lowered
        for keyword in (
            "rekening",
            "no rek",
            "norek",
            "nomor rek",
            "nomor rekening",
            "transfer",
            "a/n",
            "atas nama",
            "bank",
        )
    )


def _is_transaction_history_number(raw: str, digits: str, surrounding: str) -> bool:
    lowered = surrounding.lower()
    if re.search(r"\b20\d{2}[-/]\d{1,2}[-/]\d{1,2}\b", raw) or re.search(
        r"\b20\d{2}[-/]\d{1,2}[-/]\d{1,2}\b",
        surrounding,
    ):
        return True
    if digits.startswith("20") and any(
        marker in lowered
        for marker in ("idr", "setoran terakhir", "withdraw", "deposit,", "riwayat", "history")
    ):
        return True
    return False


def _extract_ewallet_identifier(provider: str, surrounding: str) -> str:
    provider_match = re.search(re.escape(provider), surrounding, re.I)
    if not provider_match:
        return ""
    tail = surrounding[provider_match.end() : provider_match.end() + 80]
    phone_match = PHONE_RE.search(tail)
    if not phone_match:
        return ""
    normalized = _digits(phone_match.group(0))
    if normalized.startswith("0"):
        normalized = "62" + normalized[1:]
    return f"+{normalized}"


def _digits(value: str) -> str:
    return re.sub(r"\D+", "", value)


def _surrounding_text(text: str, start: int, end: int, radius: int = 80) -> str:
    return re.sub(r"\s+", " ", text[max(0, start - radius) : min(len(text), end + radius)]).strip()
