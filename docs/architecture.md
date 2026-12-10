# Architecture

GamblingSweep follows the requested investigation pipeline:

```mermaid
flowchart TD
  U["User / Investigator"] --> FE["Next.js Dashboard"]
  FE --> API["Backend API"]
  API --> AUTH["Auth and RBAC"]
  API --> ORCH["Investigation Orchestrator"]
  ORCH --> Q["Redis Queue"]
  Q --> EXA["Exa Discovery Agent"]
  Q --> BU["Browser Use Crawl Worker"]
  Q --> CLS["AI Classification Agent"]
  Q --> EXT["Payment Evidence Extractor"]
  Q --> REP["Report Generator"]
  EXA --> EXAAPI["Exa Search API"]
  EXA --> DB[("PostgreSQL")]
  BU --> BUGENT["Browser Use Agent"]
  BUGENT --> BROWSER["Local or Cloud Browser Session"]
  BU --> STORAGE[("S3 / MinIO")]
  BU --> DB
  CLS --> LLM["LLM API"]
  CLS --> DB
  EXT --> LLM
  EXT --> DB
  REP --> STORAGE
  REP --> DB
  API --> AUDIT[("Audit Logs")]
  API --> EVENTS[("Agent Events")]
```

## MVP Runtime

- API exposes typed REST and SSE endpoints.
- The repository starts empty by default; investigations, targets, evidence, and screenshots come from API requests and worker callbacks.
- Queue jobs are published to Redis using deterministic job names.
- Python workers can run one-off CLI jobs or Redis loops.
- Prisma schema documents the database contract and is ready for migration when persistent repositories replace the MVP in-memory repository.

## Agent Events

Every stage writes `agent_events`:

- `search`: discovery, rejection, target creation.
- `browser`: Browser Use navigation and crawl status.
- `scrape`: screenshot and extracted DOM metadata.
- `classify`: classification label and risk.
- `extract`: payment/contact evidence.
- `report`: JSON/PDF report generation.
- `system`: orchestration lifecycle.
