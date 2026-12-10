# Agent Design

## Autonomous Discovery Agent

Autonomous mode is an API-side scheduler for 24/7 unattended discovery. When `AUTONOMOUS_MODE_ENABLED=true` or `/api/autonomous/start` is called, it:

- generates rotating Indonesian gambling/payment keyword batches from `AUTONOMOUS_SEED_KEYWORDS`;
- creates a new investigation as `agent_autonomous`;
- queues the normal discovery job so the Exa discovery worker can find candidate sites;
- receives discovery results through `POST /api/internal/discovery-results`, stores discovered targets, and queues Browser Use crawls;
- queues Browser Use crawl jobs for any seed targets through the same orchestrator path;
- enforces `AUTONOMOUS_MAX_INVESTIGATIONS_PER_DAY` and prevents overlapping runs.

The mode does not bypass the existing safety model. Browser execution remains inside the Browser Use worker, with URL validation, blocklist/private-IP guards, domain fences, and the configured local/cloud `Browser` mode. Use `BROWSER_USE_MODE=cloud` to run production crawls with `Browser(use_cloud=True)`, or `BROWSER_USE_MODE=auto` to try local first and escalate to Browser Use Cloud when local navigation and read-only HTTP fallback produce no usable evidence.

## Browser Use Crawl Worker

The crawl worker receives a `CRAWL_JOB`, validates it with Pydantic v2, checks URL safety, then opens the page with Browser Use.

Default LLM:

```python
llm = ChatBrowserUse()
```

Browser selection:

- `BROWSER_USE_MODE=local`: creates a local `Browser`.
- `BROWSER_USE_MODE=cloud`: creates `Browser(use_cloud=True)`.
- `BROWSER_USE_MODE=auto`: creates a local `Browser` first, then retries with `Browser(use_cloud=True)` when local crawling is blocked or empty and `BROWSER_USE_API_KEY` is configured.

The worker task instructs the agent to observe, scroll, identify links/buttons/forms/payment and gambling indicators, and return structured JSON only.

## Classification Worker

The classifier combines Exa context, Browser Use crawl output, and payment/gambling indicators. It distinguishes generic games from suspected gambling by requiring combined indicators such as deposit/withdraw paths, betting terminology, admin contact, and payment metadata.

When `AI_LLM_ENABLED=true` and `LLM_MODEL` is set, the worker calls the configured JSON LLM provider and validates the result with Pydantic v2. `LLM_PROVIDER=google` uses Gemini `generateContent` and requires `GOOGLE_API_KEY`, `GEMINI_API_KEY`, `OPENAI_API_KEY`, or `LLM_API_KEY`; otherwise the worker uses an OpenAI-compatible `/chat/completions` endpoint and can run against local endpoints without an API key. If the LLM is unavailable or returns invalid JSON, the deterministic classifier result is used.

Validated classification results are posted to `POST /api/internal/classification-results` with `x-internal-api-key`, where the API stores the classification, updates target risk/status, and emits the agent event stream entry.

## Evidence Extractor

Extraction uses deterministic regex first, then allows an LLM-backed structured extraction pass. The regex layer detects:

- Indonesian phone/WhatsApp numbers.
- Bank account-like digit sequences.
- Bank names.
- E-wallet providers.
- QRIS and payment keywords.

The LLM extraction path uses the regex output as a baseline and is not allowed to invent evidence outside the supplied crawl text.

Validated extraction results are posted to `POST /api/internal/extraction-results`, where the API creates normalized phone, bank-account, e-wallet, QRIS, and payment-keyword evidence rows linked to the crawled page and screenshot.

## Event Contract

Each worker emits events with:

- `investigation_id`
- `target_id`
- `crawled_page_id`
- `agent_id`
- `agent_name`
- `channel`
- `event_type`
- `message`
- `metadata`
- `created_at`
