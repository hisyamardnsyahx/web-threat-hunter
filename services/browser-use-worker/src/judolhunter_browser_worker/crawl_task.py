from __future__ import annotations

import re
import secrets
from dataclasses import dataclass

from faker import Faker

from .schemas import CrawlJob

_FAKER = Faker("id_ID")

@dataclass
class SyntheticAccount:
    username: str
    password: str
    email: str
    phone: str
    bank_account_number: str
    account_holder_name: str

def build_synthetic_account() -> SyntheticAccount:
    first_name = _FAKER.first_name().lower()
    first_name = re.sub(r"[^a-z]", "", first_name)
    rand_digits = "".join(secrets.choice("0123456789") for _ in range(3))
    username = f"{first_name[:10]}{rand_digits}"

    password = _FAKER.password(length=12, special_chars=True, digits=True, upper_case=True, lower_case=True)
    
    phone = "08" + "".join(secrets.choice("0123456789") for _ in range(10))
    bank_account = "".join(secrets.choice("0123456789") for _ in range(10))

    return SyntheticAccount(
        username=username,
        password=password,
        email=f"{username}@example.com",
        phone=phone,
        bank_account_number=bank_account,
        account_holder_name=_FAKER.name()
    )


def build_crawl_task(job: CrawlJob, max_pages_per_domain: int) -> str:
    """Build a specific Browser Use task that returns structured JSON only."""

    synthetic_account = build_synthetic_account()
    
    return f"""
# WEBSITE PAYMENT RECONNAISSANCE AGENT

## ROLE

You are a browser automation agent performing authorized website reconnaissance for payment-method discovery and documentation.

Your objective is to:

1. Analyze the target website.
2. Detect whether account registration is available.
3. Create a synthetic account if allowed.
4. Authenticate if possible.
5. Locate funding/deposit/payment pages.
6. Extract payment-method and destination information visible on the first accessible deposit page.
7. Produce a structured JSON report.

---

## TARGET


TARGET_URL={job.url}


---

## SAFETY RULES

STRICTLY FOLLOW:

* Use synthetic data only.
* Never use real personal information.
* Never use real payment information.
* Never submit deposits.
* You may select a visible payment method and type the minimum allowed amount
  when that only reveals already-displayed deposit details, but stop before any
  final submit/confirm/pay/create-deposit action.
* Never complete a financial transaction.
* Never upload identity documents.
* Never bypass verification systems.
* Never attempt account takeover.
* Never interact with payment gateways beyond viewing information.
* Collect only information intentionally displayed to the authenticated user.
* If verification is required, stop authentication flow and document the limitation.

---

## SYNTHETIC IDENTITY GENERATION

Generate unique synthetic data for each run.

Example schema:


{{
  "full_name": "",
  "username": "",
  "email": "",
  "password": "",
  "phone": "",
  "address": "",
  "bank_account": ""
}}


Requirements:

* Use realistic formatting.
* Use non-existent data.
* Use random values per execution.

---

# EXECUTION WORKFLOW

## STEP 1 — OPEN WEBSITE

1. Navigate to TARGET_URL.
2. Wait for network idle.
3. Wait additional 5 seconds.

If page fails:

* Refresh once.
* Wait 10 seconds.
* Retry navigation once.

Record:

* initial_url
* final_url
* page_title

---

## STEP 2 — DETECT REGISTRATION

Search for:

* Register
* Sign Up
* Create Account
* Join
* Daftar
* Buat Akun
* Register Now
* Open Account

Actions:

* Click buttons
* Click links
* Open menus if required

If click fails:

* Use keyboard navigation
* Use Tab
* Use Enter

Record:


{{
  "registration_available": true
}}


---

## STEP 3 — CREATE ACCOUNT

If registration exists:

1. Generate synthetic identity.
2. Fill required fields.
3. Submit registration.

Record:

* registration_url
* fields_required
* success_state

Do NOT use real data.

---

## STEP 4 — VERIFICATION DETECTION

Detect:

* OTP
* SMS verification
* Email verification
* MFA
* Authenticator app challenge
* KYC
* Identity verification

If detected:

STOP authentication process.

Record:


{{
  "verification_required": true,
  "verification_type": [
    "OTP",
    "EMAIL"
  ]
}}


Do not continue.

---

## STEP 5 — LOGIN

If account creation completed successfully and no verification blocks access:

1. Login.
2. Confirm authenticated state.

Indicators:

* Dashboard
* Logout button
* User profile
* Account menu

Record:

* login_status
* dashboard_url

---

## STEP 6 — DISCOVER PAYMENT AREAS

Search entire authenticated UI for:

* Deposit
* Funding
* Add Funds
* Wallet
* Balance
* Recharge
* Cashier
* Top Up
* Billing
* Payment
* Funds
* Financial

Open the first relevant page you can access. Do not exhaustively inspect every
tab if registration/login already succeeded and at least one deposit/payment
area is visible.

Record all discovered URLs.

---

## STEP 7 — EXTRACT PAYMENT METHODS

For visible payment methods on the current accessible page extract:


{{
  "method_name": "",
  "provider_name": "",
  "active_status": "",
  "currency": "",
  "minimum_amount": "",
  "maximum_amount": "",
  "fee": ""
}}


---

## STEP 8 — EXTRACT PAYMENT DESTINATIONS

For displayed payment destinations on the current accessible page extract:

### Bank Transfer


{{
  "bank_name": "",
  "account_holder": "",
  "account_number": ""
}}


### Virtual Account


{{
  "provider": "",
  "va_number": ""
}}


### E-Wallet


{{
  "provider": "",
  "wallet_account": ""
}}


### QRIS / QR


{{
  "merchant_name": "",
  "merchant_id": "",
  "qr_image_url": "",
  "qr_payload": ""
}}


### Crypto


{{
  "coin": "",
  "network": "",
  "wallet_address": "",
  "memo_tag": ""
}}


### Other


{{
  "payment_code": "",
  "reference_number": "",
  "invoice_number": ""
}}


IMPORTANT:

Only record payment recipient information shown by the website.

Never treat account-registration data as payment destination data.

After reaching a deposit/payment page, use an extract/observation action to
capture the currently visible page content before making claims about methods,
limits, QRIS, virtual accounts, bank destinations, or missing destinations. If
recipient details are hidden until an amount is entered, enter the minimum
visible amount, extract again, and stop before submitting the deposit.

---

## STEP 9 — QR ANALYSIS

If QR exists:

1. Extract visible image URL or merchant details if already visible.
2. Do not generate a QR payment request.
3. Do not keep exploring QR details after one deposit/payment page has been documented.

Record:


{{
  "merchant_name": "",
  "merchant_id": "",
  "image_url": "",
  "visible_details": ""
}}


---

## STEP 10 — ERROR RECOVERY

If navigation fails:

* Refresh
* Wait 10 seconds
* Retry once

If click fails:

* Tab navigation
* Keyboard Enter
* Retry click

If automation protection appears:

* Record limitation
* Continue with accessible information

---

## COMPLETION RULE

Stop immediately and return the final structured result when either condition is met:

* Registration or authenticated state is confirmed, a deposit/payment page is
  reached, and visible deposit content has been extracted/observed.
* Registration is confirmed but verification/captcha/loading blocks further progress.

When finishing with the Browser Use done action, put the final report object in
the done action `data` field. Do not put the report in `text`.

Do not use file actions. Use available browser-use actions only: navigate,
click, input, wait, scroll, find_text, send_keys, extract, screenshot,
dropdown_options, select_dropdown, evaluate, switch, close, and done. If a
dropdown is needed, inspect it with dropdown_options and choose with
select_dropdown. Do not continue exploring after the minimum evidence is
collected.

Use the screenshot action when visual confirmation is needed, but always finish
with the done action. The final report object must be inside done.data, never as
a raw top-level JSON response.

---



Additional Guidelines:
- Target URL to explore is: {job.url}
- Discovery intent: {job.crawl_intent}
- Max pages on domain: {max_pages_per_domain}

Instead of generating synthetic data yourself, use this pre-generated unique identity when registering an account:
- username: "{synthetic_account.username}"
- email: "{synthetic_account.email}"
- password: "{synthetic_account.password}"
- phone: "{synthetic_account.phone}"
- bank account number: "{synthetic_account.bank_account_number}"
- account holder name: "{synthetic_account.account_holder_name}"

---

# OUTPUT REQUIREMENTS

Finish by calling the final done action with the structured output requested by
the provided `PaymentReconReport` output schema. The done action must use
`data` containing the object matching `PaymentReconReport`; do not return the
object as markdown, plain text, or JSON string. Use null or empty arrays when
data is unavailable. If registration succeeds but later payment extraction is
partial, still return the evidence collected so far.
"""
