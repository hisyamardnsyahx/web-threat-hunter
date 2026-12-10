# API

The API is mounted under `/api`.

## Investigations

- `POST /api/investigations` - bearer token, roles: `investigator`, `supervisor`, `admin`
- `GET /api/investigations`
- `GET /api/investigations/:id`
- `PATCH /api/investigations/:id` - bearer token, roles: `investigator`, `supervisor`, `admin`
- `DELETE /api/investigations/:id` - bearer token, roles: `supervisor`, `admin`
- `POST /api/investigations/:id/run` - bearer token, roles: `investigator`, `supervisor`, `admin`
- `POST /api/investigations/:id/stop` - bearer token, roles: `investigator`, `supervisor`, `admin`
- `POST /api/investigations/:id/retry` - bearer token, roles: `investigator`, `supervisor`, `admin`

## Auth

- `POST /api/auth/login`
- `GET /api/auth/me` - bearer token

## Targets

- `GET /api/investigations/:id/targets`
- `GET /api/targets/:id`
- `PATCH /api/targets/:id/status` - bearer token, roles: `analyst`, `supervisor`, `admin`

## Agent Events

- `GET /api/investigations/:id/agent-events`
- `GET /api/investigations/:id/stream`
- `GET /api/investigations/:id/agents`
- `GET /api/investigations/:id/stats`

## Evidence

- `GET /api/evidence`
- `GET /api/evidence/:id`
- `GET /api/targets/:id/evidence`
- `GET /api/targets/:id/screenshots`
- `GET /api/targets/:id/classification`
- `PATCH /api/evidence/:id/status` - bearer token, roles: `analyst`, `supervisor`, `admin`

## Reports

- `POST /api/investigations/:id/reports` - bearer token, roles: `analyst`, `supervisor`, `admin`
- `GET /api/reports/:id/download` - bearer token, roles: `analyst`, `supervisor`, `admin`

## Settings

- `GET /api/settings` - bearer token, roles: `supervisor`, `admin`
- `PATCH /api/settings` - bearer token, role: `admin`

## Autonomous Agent

- `GET /api/autonomous/status` - bearer token, roles: `investigator`, `supervisor`, `admin`
- `POST /api/autonomous/run-once` - bearer token, roles: `supervisor`, `admin`
- `POST /api/autonomous/start` - bearer token, roles: `supervisor`, `admin`
- `POST /api/autonomous/stop` - bearer token, roles: `supervisor`, `admin`

When enabled, the autonomous agent runs on the API process timer, generates defensive OSINT keyword batches from `AUTONOMOUS_SEED_KEYWORDS`, creates an investigation owned by `agent_autonomous`, and calls the normal investigation orchestrator. Discovery and Browser Use crawl execution still happen through the configured Redis queues and workers.

## Internal Worker Callbacks

- `POST /api/internal/agent-events` - `x-internal-api-key`
- `POST /api/internal/discovery-results` - `x-internal-api-key`
- `POST /api/internal/crawl-results` - `x-internal-api-key`
- `POST /api/internal/classification-results` - `x-internal-api-key`
- `POST /api/internal/extraction-results` - `x-internal-api-key`

Successful discovery-result callbacks create `exa` targets, reject blocked/private URLs, emit discovery events, and enqueue crawl jobs for Browser Use.

Successful crawl-result callbacks enqueue classification and extraction jobs with the crawled page URL, title, visible text, links, buttons, and indicator arrays so the AI worker has the evidence needed to classify/extract without another API lookup.
