# GamblingSweep

GamblingSweep adalah monorepo OSINT untuk investigasi situs yang diduga berisi aktivitas judi online. Sistem ini terdiri dari dashboard Next.js, API NestJS, Redis queue, PostgreSQL, MinIO, dan worker Python yang berjalan sebagai agent runtime terpisah.

Dokumentasi ini sengaja ditulis operasional: apa yang benar-benar ada di repo, bagaimana service saling terhubung, agent apa yang berjalan, queue apa yang dipakai, env apa yang wajib, dan command apa yang perlu dipakai untuk menjalankan atau memverifikasi sistem.


---

## Daftar Isi

- [Status Implementasi Saat Ini](#status-implementasi-saat-ini)
- [Stack Teknologi](#stack-teknologi)
- [Struktur Monorepo](#struktur-monorepo)
- [Arsitektur Sistem](#arsitektur-sistem)
- [5 AI Agent Runtime Nyata](#5-ai-agent-runtime-nyata)
- [Alur Investigasi End-to-End](#alur-investigasi-end-to-end)
- [Queue Redis](#queue-redis)
- [Event Runtime Agent](#event-runtime-agent)
- [Operations Dashboard](#operations-dashboard)
- [Environment Variable](#environment-variable)
- [Setup Lokal](#setup-lokal)
- [Menjalankan Semua Service dengan Docker Compose](#menjalankan-semua-service-dengan-docker-compose)
- [Command Worker](#command-worker)
- [API Reference](#api-reference)
- [Autentikasi Dashboard](#autentikasi-dashboard)
- [Storage dan Evidence](#storage-dan-evidence)
- [Security Guardrails](#security-guardrails)
- [Testing dan Verifikasi](#testing-dan-verifikasi)
- [Troubleshooting](#troubleshooting)
- [Catatan Batasan Saat Ini](#catatan-batasan-saat-ini)

---

## Status Implementasi Saat Ini

Komponen utama yang ada:

- Dashboard web: `apps/web`
- API backend: `services/api`
- Browser worker: `services/browser-use-worker`
- AI worker: `services/ai-worker`
- Discovery worker: `services/discovery-worker`
- Docker Compose: `infra/docker/docker-compose.yml`
- Shared workspace pnpm: `pnpm-workspace.yaml`

Service yang tersedia di Docker Compose:

- `postgres`
- `redis`
- `minio`
- `api`
- `web`
- `browser-use-worker`
- `discovery-worker`
- `classifier-agent`
- `extractor-agent`
- `reporter-agent`

Agent runtime yang diharapkan muncul di Operations ketika benar-benar hidup:

- `discovery-agent`
- `browser-agent`
- `classifier-agent`
- `extractor-agent`
- `reporter-agent`

Perbedaan penting:

- Nama service/container adalah unit deployment.
- Nama agent runtime adalah identitas operasional yang dikirim ke backend melalui event.
- `classifier-agent`, `extractor-agent`, dan `reporter-agent` memakai codebase Python yang sama (`services/ai-worker`), tetapi command worker-nya berbeda.
- `browser-use-worker` adalah nama service, tetapi agent runtime yang dikirim ke backend adalah `browser-agent`.
- `discovery-worker` adalah nama service, tetapi agent runtime yang dikirim ke backend adalah `discovery-agent`.

---

## Stack Teknologi

Frontend:

- Next.js 15
- React 19
- TypeScript
- Tailwind CSS
- shadcn-style component structure
- Server-side data fetching ke API backend

Backend:

- NestJS
- TypeScript
- Prisma optional persistence
- In-memory repository untuk mode MVP/test
- PostgreSQL untuk mode persistence
- Redis untuk queue worker
- SSE untuk stream event investigasi
- JWT auth untuk dashboard/API

Worker:

- Python 3.11
- `uv`
- Typer CLI
- Pydantic v2
- Redis client
- httpx
- Browser Use untuk crawling
- Deterministic fallback untuk classification/extraction
- Optional LLM provider untuk classification/extraction/crawling

Infrastructure:

- Docker Compose
- PostgreSQL 16
- Redis 7
- MinIO

---

## Struktur Monorepo

```text
.
|-- apps
|   `-- web
|       |-- app
|       |-- components
|       `-- lib
|-- services
|   |-- api
|   |   |-- src
|   |   |-- test
|   |   `-- prisma
|   |-- ai-worker
|   |   |-- src/judolhunter_ai_worker
|   |   `-- tests
|   |-- browser-use-worker
|   |   |-- src/judolhunter_browser_worker
|   |   `-- tests
|   `-- discovery-worker
|       |-- src/judolhunter_discovery_worker
|       `-- tests
|-- infra
|   `-- docker
|       `-- docker-compose.yml
|-- packages
|-- docs
|-- .env.example
|-- package.json
|-- pnpm-lock.yaml
`-- pnpm-workspace.yaml
```

File penting:

- `apps/web/lib/api.ts`: akses data dashboard dari backend.
- `apps/web/app/dashboard/operations/page.tsx`: halaman Operations.
- `apps/web/components/agents/agent-card.tsx`: kartu agent runtime.
- `services/api/src/routes/agent-events/agent-events.service.ts`: agregasi event menjadi daftar agent runtime.
- `services/api/src/routes/agent-events/internal-agent-events.controller.ts`: endpoint internal untuk heartbeat/job event worker.
- `services/api/src/queues/queue.service.ts`: queue Redis yang digunakan API.
- `services/ai-worker/src/judolhunter_ai_worker/worker.py`: loop worker classifier, extractor, reporter.
- `services/ai-worker/src/judolhunter_ai_worker/agent_runtime.py`: metadata dan event runtime agent AI.
- `services/browser-use-worker/src/judolhunter_browser_worker/agent_runtime.py`: event runtime browser agent.
- `services/discovery-worker/src/judolhunter_discovery_worker/agent_runtime.py`: event runtime discovery agent.
- `infra/docker/docker-compose.yml`: deployment lokal semua service.

---

## Arsitektur Sistem

Visual arsitektur sistem:

### System Architecture

![System Architecture](docs/images/system-architecture.jpeg)

### Callback Flow

![Callback Flow](docs/images/callback-flow.jpg)

---

## 5 AI Agent Runtime Nyata

Operations menampilkan 5 agent ini hanya jika backend menerima event runtime dari worker.

| Agent ID           | Nama             | Source Code                   | Docker Service       | Queue Utama                       | Channel    | Tugas                                                                                        |
| ------------------ | ---------------- | ----------------------------- | -------------------- | --------------------------------- | ---------- | -------------------------------------------------------------------------------------------- |
| `discovery-agent`  | Discovery Agent  | `services/discovery-worker`   | `discovery-worker`   | `judolhunter:discovery:jobs`      | `search`   | Mencari target/domain kandidat dari keyword OSINT via Exa/search flow.                       |
| `browser-agent`    | Browser Agent    | `services/browser-use-worker` | `browser-use-worker` | `judolhunter:crawl:jobs`          | `browser`  | Membuka target, crawl halaman, mengambil screenshot, text, link, form, dan indikator.        |
| `classifier-agent` | Classifier Agent | `services/ai-worker`          | `classifier-agent`   | `judolhunter:classification:jobs` | `classify` | Mengklasifikasi halaman menjadi non-gambling, possible, suspected, atau confirmed indicator. |
| `extractor-agent`  | Extractor Agent  | `services/ai-worker`          | `extractor-agent`    | `judolhunter:extraction:jobs`     | `extract`  | Mengekstrak bukti pembayaran/kontak dari halaman yang sudah lolos threshold klasifikasi.     |
| `reporter-agent`   | Reporter Agent   | `services/ai-worker`          | `reporter-agent`     | `judolhunter:report:jobs`         | `report`   | Menunggu/menangani job report dan mengirim telemetry runtime report agent.                   |

Detail penting:

- Agent bukan data hardcoded frontend.
- Agent muncul setelah ada event dengan `agentId` runtime.
- Heartbeat dipakai untuk menunjukkan worker hidup walaupun belum memproses job.
- Job event dipakai untuk menunjukkan agent sedang bekerja atau selesai bekerja.
- Latency diambil dari metadata durasi event seperti `durationMs`, `latencyMs`, atau `elapsedMs`.
- Throughput saat ini ditampilkan sebagai jumlah event yang berhasil diamati backend.
- Jika tidak ada active investigation atau belum ada event, Operations menampilkan empty state.

---

## Alur Investigasi End-to-End

```mermaid
sequenceDiagram
  actor User as Investigator
  participant Web as Next.js Dashboard
  participant API as NestJS API
  participant Redis as Redis
  participant Discovery as discovery-agent
  participant Browser as browser-agent
  participant Classifier as classifier-agent
  participant Extractor as extractor-agent
  participant Reporter as reporter-agent

  User->>Web: Buat / jalankan investigation
  Web->>API: POST /api/investigations/:id/run
  API->>Redis: Queue discovery/crawl job
  Discovery->>API: POST /api/internal/agent-events heartbeat
  Discovery->>Redis: Ambil discovery job
  Discovery->>API: POST /api/internal/discovery-results
  API->>Redis: Queue crawl job
  Browser->>API: POST /api/internal/agent-events heartbeat
  Browser->>Redis: Ambil crawl job
  Browser->>API: POST /api/internal/crawl-results
  API->>Redis: Queue classification job
  Classifier->>API: POST /api/internal/agent-events heartbeat
  Classifier->>Redis: Ambil classification job
  Classifier->>API: POST /api/internal/classification-results
  API->>Redis: Queue extraction job jika label suspected/confirmed
  Extractor->>API: POST /api/internal/agent-events heartbeat
  Extractor->>Redis: Ambil extraction job
  Extractor->>API: POST /api/internal/extraction-results
  Reporter->>API: POST /api/internal/agent-events heartbeat/report event
  Web->>API: GET /api/investigations/:id/agents
  API-->>Web: 5 runtime agents jika event sudah ada
```

Tahapan detail:

1. Investigator membuat investigation dari dashboard.
2. API menyimpan metadata investigation.
3. API memasukkan job ke Redis sesuai kebutuhan.
4. Worker mengambil job dengan `BLPOP`.
5. Worker mengirim heartbeat berkala ke API internal event endpoint.
6. Worker mengirim event `started` saat job mulai.
7. Worker menjalankan tugasnya.
8. Worker mengirim event terminal seperti `completed`, `discovered`, `classified`, atau `extracted`.
9. Worker mengirim hasil ke endpoint internal khusus hasil.
10. API menyimpan result ke repository/persistence.
11. API mengirim event SSE untuk dashboard.
12. Operations mengambil daftar agent runtime dari agregasi event backend.

---

## Queue Redis

Semua queue memakai prefix `judolhunter`.

| Queue                             | Producer                                       | Consumer           | Payload Umum                                                 |
| --------------------------------- | ---------------------------------------------- | ------------------ | ------------------------------------------------------------ |
| `judolhunter:discovery:jobs`      | API/autonomous flow                            | `discovery-agent`  | keyword, investigation id, search mode, limit                |
| `judolhunter:crawl:jobs`          | API setelah target dibuat                      | `browser-agent`    | target id, investigation id, URL, depth                      |
| `judolhunter:classification:jobs` | API setelah crawl result masuk                 | `classifier-agent` | target id, crawled page id, text, screenshot info            |
| `judolhunter:extraction:jobs`     | API setelah classification suspected/confirmed | `extractor-agent`  | target id, crawled page id, visible text, payment candidates |
| `judolhunter:report:jobs`         | API/report workflow                            | `reporter-agent`   | investigation/report payload                                 |

Catatan:

- Worker menggunakan blocking pop dengan timeout, bukan blocking selamanya.
- Timeout diperlukan agar worker tetap bisa mengirim heartbeat walaupun queue kosong.
- Queue result tambahan dapat dipakai worker tertentu, misalnya `judolhunter:crawl:jobs:results` atau `judolhunter:discovery:jobs:results`.

---

## Event Runtime Agent

Endpoint internal utama:

```text
POST /api/internal/agent-events
```

Event minimal:

```json
{
  "investigationId": "inv_123",
  "agentId": "classifier-agent",
  "agentName": "Classifier Agent",
  "channel": "classify",
  "eventType": "heartbeat",
  "message": "Classifier Agent heartbeat.",
  "metadata": {
    "role": "Risk classification and false-positive review",
    "channels": ["classify"]
  }
}
```

Event type yang dikenal:

- `started`
- `heartbeat`
- `progress`
- `navigation`
- `browser_action`
- `discovered`
- `rejected`
- `extracted`
- `classified`
- `screenshot_captured`
- `completed`
- `failed`

Channel yang dikenal:

- `search`
- `browser`
- `scrape`
- `classify`
- `extract`
- `report`
- `system`

Mapping status di Operations:

| Event Type   | Status UI   |
| ------------ | ----------- |
| `heartbeat`  | `standby`   |
| `failed`     | `failed`    |
| `rejected`   | `failed`    |
| `completed`  | `completed` |
| `discovered` | `completed` |
| `classified` | `completed` |
| `extracted`  | `completed` |
| event lain   | `running`   |

Latency:

- Backend mencari metadata numeric dalam urutan `durationMs`, `latencyMs`, lalu `elapsedMs`.
- Jika tidak ada durasi, latency tampil sebagai `n/a`.
- Jika durasi di bawah 1000 ms, formatnya `123ms`.
- Jika durasi di atas atau sama dengan 1000 ms, formatnya dibulatkan ke detik seperti `2s`.

Throughput:

- Throughput saat ini dihitung dari jumlah event runtime per agent.
- Format saat ini seperti `1 event observed` atau `12 events observed`.
- Ini bukan request-per-second.
- Ini adalah metrik observasi event backend yang real dari event yang diterima.

Filter agent nyata:

- Event default lama dengan `agentId = agent_1` tidak dianggap sebagai agent runtime kecuali punya `targetId` atau `crawledPageId`.
- Tujuannya agar Operations tidak menghidupkan agent palsu hanya dari fallback/default lama.

---

## Operations Dashboard

Halaman:

```text
/dashboard/operations
```

Data yang digunakan:

- `getDashboardData()`
- `getAutonomousStatus()`
- `getRuntimeSettings()`
- `getInvestigationAgents(activeInvestigation.id)`

Endpoint backend yang dipakai untuk agent:

```text
GET /api/investigations/:id/agents
```

Perilaku yang benar:

- Jika belum ada active investigation, agent list kosong.
- Jika active investigation ada tetapi worker belum mengirim event, agent list kosong.
- Jika worker hidup dan mengirim heartbeat, agent muncul sebagai `standby`.
- Jika worker sedang memproses job, agent dapat terlihat `running`.
- Jika worker selesai memproses job, agent dapat terlihat `completed`.
- Jika worker gagal, agent terlihat `failed`.
- Tidak ada fallback hardcoded 5 kartu di frontend.

Panel Operations:

- Agent cards: status runtime per agent.
- Job Monitor: ringkasan target/job dari data investigation.
- System Log: event stream investigasi.
- Autonomous Mode: tombol start/stop/run-once autonomous mode.
- Runtime Settings: browser mode, LLM, Exa, storage.
- Security Guardrails: blocklist, allowlist, rate limit, readiness secret.

Cara memastikan data real:

1. Jalankan stack.
2. Pastikan ada investigation.
3. Pastikan worker mengirim heartbeat/job event.
4. Buka `/dashboard/operations`.
5. Jika agent muncul, cek event terkait di `/api/investigations/:id/agent-events`.
6. Jika agent tidak muncul, berarti backend belum menerima event runtime untuk investigation tersebut.

---

## Environment Variable

File contoh:

```text
.env.example
```

Copy ke:

```bash
cp .env.example .env
```

Pada Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

### Core Backend

| Variable                 |                                             Default Contoh | Wajib                | Keterangan                                         |
| ------------------------ | ---------------------------------------------------------: | -------------------- | -------------------------------------------------- |
| `DATABASE_URL`           | `postgresql://postgres:postgres@postgres:5432/judolhunter` | Ya untuk persistence | URL PostgreSQL. Di Docker memakai host `postgres`. |
| `PRISMA_ENABLED`         |                                                    `false` | Tidak                | `true` untuk mengaktifkan Prisma persistence.      |
| `REDIS_URL`              |                                     `redis://redis:6379/0` | Ya untuk worker      | URL Redis. Di Docker memakai host `redis`.         |
| `INTERNAL_API_KEY`       |                                         `dev-internal-key` | Ya                   | Secret untuk endpoint internal worker.             |
| `JWT_SECRET`             |                                  `change-me-in-production` | Ya                   | Secret JWT API. Harus diganti untuk production.    |
| `AUTH_TOKEN_TTL_SECONDS` |                                                    `28800` | Tidak                | Masa berlaku token auth.                           |

### API URL

| Variable              |          Default Contoh | Dipakai Oleh                   | Keterangan                                                                               |
| --------------------- | ----------------------: | ------------------------------ | ---------------------------------------------------------------------------------------- |
| `API_URL`             | `http://localhost:4000` | Web server, worker             | Base URL API dari proses yang memanggil. Di Docker worker/web memakai `http://api:4000`. |
| `NEXT_PUBLIC_API_URL` | `http://localhost:4000` | Browser/client                 | URL API yang aman diekspos ke frontend.                                                  |
| `APP_URL`             | `http://localhost:3000` | Web route proxy/internal fetch | Base URL web app.                                                                        |

### Dashboard Auth

| Variable                     |                   Default Contoh | Wajib            | Keterangan                                                                           |
| ---------------------------- | -------------------------------: | ---------------- | ------------------------------------------------------------------------------------ |
| `AUTH_ADMIN_EMAIL`           |        `admin@judolhunter.local` | Ya               | Akun seed/admin auth backend.                                                        |
| `AUTH_ADMIN_PASSWORD`        |              `judolhunter-admin` | Ya               | Password admin.                                                                      |
| `AUTH_SUPERVISOR_EMAIL`      |   `supervisor@judolhunter.local` | Tidak            | Akun supervisor.                                                                     |
| `AUTH_SUPERVISOR_PASSWORD`   |         `judolhunter-supervisor` | Tidak            | Password supervisor.                                                                 |
| `AUTH_ANALYST_EMAIL`         |      `analyst@judolhunter.local` | Tidak            | Akun analyst.                                                                        |
| `AUTH_ANALYST_PASSWORD`      |            `judolhunter-analyst` | Tidak            | Password analyst.                                                                    |
| `AUTH_INVESTIGATOR_EMAIL`    | `investigator@judolhunter.local` | Tidak            | Akun investigator.                                                                   |
| `AUTH_INVESTIGATOR_PASSWORD` |       `judolhunter-investigator` | Tidak            | Password investigator.                                                               |
| `WEB_AUTH_EMAIL`             |        `admin@judolhunter.local` | Ya untuk web SSR | Credential yang dipakai web server untuk fetch backend. Tidak ada fallback otomatis. |
| `WEB_AUTH_PASSWORD`          |              `judolhunter-admin` | Ya untuk web SSR | Password untuk `WEB_AUTH_EMAIL`.                                                     |

### Discovery / Exa

| Variable       |       Default Contoh | Wajib                | Keterangan                   |
| -------------- | -------------------: | -------------------- | ---------------------------- |
| `EXA_API_KEY`  |               kosong | Wajib untuk Exa real | API key Exa untuk discovery. |
| `EXA_BASE_URL` | `https://api.exa.ai` | Tidak                | Base URL Exa.                |

### LLM

| Variable              | Default Contoh | Wajib                         | Keterangan                                                                   |
| --------------------- | -------------: | ----------------------------- | ---------------------------------------------------------------------------- |
| `LLM_PROVIDER`        |       `google` | Jika LLM aktif                | Provider LLM. Bisa Google atau OpenAI-compatible sesuai implementasi worker. |
| `LLM_MODEL`           |         kosong | Jika LLM aktif                | Model LLM yang dipakai.                                                      |
| `LLM_API_BASE_URL`    |         kosong | Untuk OpenAI-compatible/local | Base URL endpoint chat completions.                                          |
| `LLM_API_KEY`         |         kosong | Tergantung provider           | API key generic jika dipakai.                                                |
| `OPENAI_API_KEY`      |         kosong | Tergantung provider           | API key OpenAI-compatible.                                                   |
| `GOOGLE_API_KEY`      |         kosong | Tergantung provider           | API key Google/Gemini.                                                       |
| `GEMINI_API_KEY`      |         kosong | Alias Google/Gemini           | Alias yang juga dibaca backend settings untuk readiness LLM.                 |
| `BROWSER_LLM_API_KEY` |         kosong | Browser worker                | API key khusus LLM browser worker jika ingin dipisah dari key global.        |
| `AI_LLM_ENABLED`      |        `false` | Tidak                         | Jika `false`, worker memakai deterministic fallback.                         |
| `LLM_TIMEOUT_SECONDS` |           `30` | Tidak                         | Timeout request LLM.                                                         |

### Browser Use

| Variable                    |         Default Contoh | Wajib                     | Keterangan                                             |
| --------------------------- | ---------------------: | ------------------------- | ------------------------------------------------------ |
| `BROWSER_USE_MODE`          |                `local` | Tidak                     | `local`, `cloud`, atau `auto`.                         |
| `BROWSER_USE_API_KEY`       |                 kosong | Untuk cloud/auto fallback | API key Browser Use Cloud.                             |
| `BROWSER_HEADLESS`          |                `false` | Tidak                     | `true` untuk headless. Docker override menjadi `true`. |
| `BROWSER_TIMEOUT_SECONDS`   |                   `30` | Tidak                     | Timeout crawl.                                         |
| `BROWSER_MAX_STEPS`         |                   `60` | Tidak                     | Batas langkah browser agent.                           |
| `BROWSER_SCREENSHOT_BUCKET` | `evidence-screenshots` | Tidak                     | Bucket screenshot.                                     |

### Autonomous Mode

| Variable                                | Default Contoh | Wajib | Keterangan                              |
| --------------------------------------- | -------------: | ----- | --------------------------------------- |
| `AUTONOMOUS_MODE_ENABLED`               |        `false` | Tidak | Mengaktifkan autonomous discovery loop. |
| `AUTONOMOUS_INTERVAL_MINUTES`           |           `60` | Tidak | Interval autonomous run.                |
| `AUTONOMOUS_MAX_KEYWORDS_PER_RUN`       |            `8` | Tidak | Batas keyword per run.                  |
| `AUTONOMOUS_MAX_INVESTIGATIONS_PER_DAY` |           `24` | Tidak | Batas investigation harian.             |
| `AUTONOMOUS_SEED_KEYWORDS`              | contoh keyword | Tidak | Seed keyword comma-separated.           |

### Storage / MinIO

| Variable        |         Default Contoh | Wajib                       | Keterangan                    |
| --------------- | ---------------------: | --------------------------- | ----------------------------- |
| `S3_ENDPOINT`   |    `http://minio:9000` | Ya untuk screenshot storage | Endpoint MinIO/S3-compatible. |
| `S3_ACCESS_KEY` |           `minioadmin` | Ya                          | Access key.                   |
| `S3_SECRET_KEY` |           `minioadmin` | Ya                          | Secret key.                   |
| `S3_BUCKET`     | `evidence-screenshots` | Ya                          | Bucket evidence.              |
| `S3_REGION`     |            `us-east-1` | Tidak                       | Region S3-compatible.         |

### Telemetry / Demo

| Variable               | Default Contoh | Keterangan                                        |
| ---------------------- | -------------: | ------------------------------------------------- |
| `ANONYMIZED_TELEMETRY` |        `false` | Telemetry anonymized jika nanti dipakai.          |

---

## Setup Lokal Docker

Prerequisite:

- Docker Desktop
- Docker Compose

Siapkan `.env`:

```bash
cp .env.example .env
```

Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

Minimal untuk local Docker:

```env
DATABASE_URL=postgresql://postgres:postgres@postgres:5432/judolhunter
PRISMA_ENABLED=true
REDIS_URL=redis://redis:6379/0
API_URL=http://localhost:4000
NEXT_PUBLIC_API_URL=http://localhost:4000
APP_URL=http://localhost:3000
WEB_AUTH_EMAIL=admin@judolhunter.local
WEB_AUTH_PASSWORD=judolhunter-admin
INTERNAL_API_KEY=dev-internal-key
JWT_SECRET=change-me-in-production
```

Untuk discovery real:

```env
EXA_API_KEY=isi_api_key_exa
```

Untuk Browser Use Cloud:

```env
BROWSER_USE_MODE=auto
BROWSER_USE_API_KEY=isi_api_key_browser_use
```

Untuk LLM real:

```env
AI_LLM_ENABLED=true
LLM_PROVIDER=google
GOOGLE_API_KEY=isi_api_key_google
LLM_MODEL=isi_model
```

Atau OpenAI-compatible:

```env
AI_LLM_ENABLED=true
LLM_PROVIDER=openai-compatible
LLM_API_BASE_URL=http://localhost:11434/v1
LLM_MODEL=nama_model
OPENAI_API_KEY=
```

---

## Menjalankan Semua Service dengan Docker Compose

Command utama:

```bash
docker compose -f infra/docker/docker-compose.yml up --build
```

Jalankan di background:

```bash
docker compose -f infra/docker/docker-compose.yml up --build -d
```

Cek service:

```bash
docker compose -f infra/docker/docker-compose.yml ps
```

Cek daftar service dari compose:

```bash
docker compose -f infra/docker/docker-compose.yml config --services
```

Expected service:

```text
redis
minio
postgres
api
browser-use-worker
classifier-agent
web
discovery-worker
extractor-agent
reporter-agent
```

Lihat log semua service:

```bash
docker compose -f infra/docker/docker-compose.yml logs -f
```

Lihat log agent tertentu:

```bash
docker compose -f infra/docker/docker-compose.yml logs -f discovery-worker
docker compose -f infra/docker/docker-compose.yml logs -f browser-use-worker
docker compose -f infra/docker/docker-compose.yml logs -f classifier-agent
docker compose -f infra/docker/docker-compose.yml logs -f extractor-agent
docker compose -f infra/docker/docker-compose.yml logs -f reporter-agent
```

Stop stack:

```bash
docker compose -f infra/docker/docker-compose.yml down
```

Stop dan hapus volume data:

```bash
docker compose -f infra/docker/docker-compose.yml down -v
```

Gunakan `down -v` hanya jika ingin reset database dan MinIO.

---

## Command Worker

### Browser Worker

Help:

```bash
cd services/browser-use-worker
uv run judolhunter-browser-worker --help
```

Run queue listener:

```bash
uv run judolhunter-browser-worker worker
```

Run manual crawl:

```bash
uv run judolhunter-browser-worker crawl \
  --url https://example.com \
  --target-id target-demo \
  --investigation-id inv-demo
```

### Discovery Worker

Help:

```bash
cd services/discovery-worker
uv run judolhunter-discovery-worker --help
```

Run queue listener:

```bash
uv run judolhunter-discovery-worker worker
```

### AI Worker

Help:

```bash
cd services/ai-worker
uv run judolhunter-ai-worker --help
```

Command yang tersedia:

```text
extract
extract-ai
classify
classify-ai
worker
classifier-worker
extractor-worker
reporter-worker
```

Run legacy combined worker:

```bash
uv run judolhunter-ai-worker worker
```

Run agent terpisah:

```bash
uv run judolhunter-ai-worker classifier-worker
uv run judolhunter-ai-worker extractor-worker
uv run judolhunter-ai-worker reporter-worker
```

Rekomendasi runtime sekarang:

- Gunakan `classifier-worker` untuk container `classifier-agent`.
- Gunakan `extractor-worker` untuk container `extractor-agent`.
- Gunakan `reporter-worker` untuk container `reporter-agent`.
- Hindari mengandalkan `worker` gabungan jika ingin observability 5 agent yang jelas.

---

## API Reference

Base URL local:

```text
http://localhost:4000/api
```

### Auth

| Method | Endpoint          | Keterangan                                   |
| ------ | ----------------- | -------------------------------------------- |
| `POST` | `/api/auth/login` | Login dan mendapatkan access token.          |
| `GET`  | `/api/auth/me`    | Mengambil user saat ini. Butuh Bearer token. |

### Investigations

| Method   | Endpoint                               | Keterangan                               |
| -------- | -------------------------------------- | ---------------------------------------- |
| `POST`   | `/api/investigations`                  | Membuat investigation.                   |
| `GET`    | `/api/investigations`                  | List investigation.                      |
| `GET`    | `/api/investigations/:id`              | Detail investigation.                    |
| `PATCH`  | `/api/investigations/:id`              | Update investigation.                    |
| `DELETE` | `/api/investigations/:id`              | Hapus investigation.                     |
| `POST`   | `/api/investigations/:id/run`          | Jalankan investigation.                  |
| `POST`   | `/api/investigations/:id/stop`         | Stop investigation.                      |
| `POST`   | `/api/investigations/:id/retry`        | Retry investigation.                     |
| `GET`    | `/api/investigations/:id/targets`      | List target investigation.               |
| `GET`    | `/api/investigations/:id/stats`        | Statistik investigation.                 |
| `GET`    | `/api/investigations/:id/agent-events` | List event agent.                        |
| `GET`    | `/api/investigations/:id/agents`       | Agregasi runtime agent untuk Operations. |

### Targets

| Method  | Endpoint                          | Keterangan                                            |
| ------- | --------------------------------- | ----------------------------------------------------- |
| `GET`   | `/api/targets/:id`                | Detail target, crawl pages, evidence, classification. |
| `PATCH` | `/api/targets/:id/status`         | Update status target.                                 |
| `GET`   | `/api/targets/:id/evidence`       | Evidence target.                                      |
| `GET`   | `/api/targets/:id/screenshots`    | Screenshot target.                                    |
| `GET`   | `/api/targets/:id/classification` | Classification target.                                |

### Evidence

| Method  | Endpoint                   | Keterangan              |
| ------- | -------------------------- | ----------------------- |
| `GET`   | `/api/evidence`            | List evidence global.   |
| `GET`   | `/api/evidence/:id`        | Detail evidence.        |
| `PATCH` | `/api/evidence/:id/status` | Update status evidence. |

### Reports

| Method | Endpoint                          | Keterangan                                                       |
| ------ | --------------------------------- | ---------------------------------------------------------------- |
| `POST` | `/api/investigations/:id/reports` | Generate report investigation dalam format JSON/PDF placeholder. |
| `GET`  | `/api/reports/:id/download`       | Download/mengambil content report berdasarkan report id.         |
| `GET`  | `/api/intel-report`               | List report yang tersedia.                                       |

### Settings

| Method  | Endpoint        | Keterangan                         |
| ------- | --------------- | ---------------------------------- |
| `GET`   | `/api/settings` | Runtime settings/readiness.        |
| `PATCH` | `/api/settings` | Update settings yang didukung API. |

### Autonomous Mode

| Method | Endpoint                   | Keterangan                       |
| ------ | -------------------------- | -------------------------------- |
| `GET`  | `/api/autonomous/status`   | Status autonomous mode.          |
| `POST` | `/api/autonomous/run-once` | Jalankan satu siklus autonomous. |
| `POST` | `/api/autonomous/start`    | Start autonomous loop.           |
| `POST` | `/api/autonomous/stop`     | Stop autonomous loop.            |

### Internal Worker Endpoints

Endpoint ini untuk worker, bukan user umum.

| Method | Endpoint                               | Pengirim             |
| ------ | -------------------------------------- | -------------------- |
| `POST` | `/api/internal/agent-events`           | Semua agent runtime. |
| `POST` | `/api/internal/discovery-results`      | `discovery-agent`.   |
| `POST` | `/api/internal/crawl-results`          | `browser-agent`.     |
| `POST` | `/api/internal/classification-results` | `classifier-agent`.  |
| `POST` | `/api/internal/extraction-results`     | `extractor-agent`.   |

Internal endpoint harus dilindungi dengan `INTERNAL_API_KEY`.

---

## Autentikasi Dashboard

Dashboard membutuhkan auth backend.

Web server melakukan login backend menggunakan:

```env
WEB_AUTH_EMAIL=
WEB_AUTH_PASSWORD=
```

Jika dua env ini kosong:

- SSR fetch dashboard tidak punya credential.
- Data dashboard dapat kosong/unavailable.
- Ini disengaja agar tidak ada fallback admin hardcoded yang menyesatkan.

Akun default untuk development ada di `.env.example`.

Untuk production:

- Ganti semua password default.
- Ganti `JWT_SECRET`.
- Jangan commit `.env`.
- Gunakan secret manager atau environment runtime.

---

## Storage dan Evidence

Storage screenshot/evidence menggunakan S3-compatible endpoint.

Local Docker memakai MinIO:

- API S3 endpoint: `http://localhost:9000` dari host.
- Docker internal endpoint: `http://minio:9000`.
- Console MinIO: `http://localhost:9001`.
- Default user: `minioadmin`.
- Default password: `minioadmin`.

Evidence yang disimpan:

- Screenshot metadata.
- Hash file.
- Extracted payment/contact evidence.
- Source domain.
- Source agent.
- Confidence.
- Status review.

Evidence status:

- `visible`
- `hidden`
- `confirmed`
- `false_positive`

Evidence confidence:

- `low`
- `medium`
- `high`
- `critical`

---

## Security Guardrails

Guardrail yang ada:

- SSRF protection di browser worker untuk memblokir private/reserved IP.
- Schema validation di API/worker.
- Internal worker endpoint menggunakan internal API key.
- Dashboard auth menggunakan JWT.
- `WEB_AUTH_EMAIL` dan `WEB_AUTH_PASSWORD` wajib untuk server-side dashboard fetch.
- Tidak ada fallback hardcoded agent di Operations.
- Tidak ada fallback hardcoded backend credential di web API helper.
- Evidence memakai hash untuk integritas file.
- Browser mode dapat dibatasi melalui env.
- Blocklist/allowlist dan rate limit tampil di Operations settings.

Hal yang harus diperhatikan:

- Jangan crawl domain internal/private.
- Jangan memasukkan credential pribadi ke target.
- Jangan mengubah passive OSINT menjadi instruksi transaksi.
- Jangan mengklaim situs positif hanya dari keyword tunggal tanpa konteks.
- Extraction hanya dilakukan setelah classification suspected/confirmed.
- Gunakan mode manual review untuk kasus yang butuh login, deposit, atau gated content.

---

## Testing dan Verifikasi

### Semua Node workspace

```bash
pnpm test
```

Build semua workspace:

```bash
pnpm build
```

Lint/typecheck semua workspace:

```bash
pnpm lint
```

### API

Run semua e2e API:

```bash
pnpm --dir services/api test
```

Run investigation e2e saja:

```bash
pnpm --dir services/api test -- --runTestsByPath test/investigations.e2e-spec.ts
```

Run test terkait Operations/agent:

```bash
pnpm --dir services/api test -- --runTestsByPath test/investigations.e2e-spec.ts -t "pipeline agents|five real runtime"
```

### Web

Typecheck web:

```bash
pnpm --dir apps/web test
```

Build web:

```bash
pnpm --dir apps/web build
```

### AI Worker

```bash
cd services/ai-worker
uv run pytest
```

### Browser Worker

```bash
cd services/browser-use-worker
uv run pytest
```

### Discovery Worker

```bash
cd services/discovery-worker
uv run pytest
```

### Docker Compose Config

```bash
docker compose -f infra/docker/docker-compose.yml config --services
```

Pastikan output memuat:

```text
classifier-agent
extractor-agent
reporter-agent
browser-use-worker
discovery-worker
```

### Verifikasi Operations Data Real

1. Jalankan stack:

```bash
docker compose -f infra/docker/docker-compose.yml up --build
```

2. Buka dashboard:

```text
http://localhost:3000/dashboard/operations
```

3. Buat atau jalankan investigation.
4. Pastikan worker hidup.
5. Cek event investigation:

```bash
curl http://localhost:4000/api/investigations/<INVESTIGATION_ID>/agent-events
```

6. Cek agent aggregation:

```bash
curl http://localhost:4000/api/investigations/<INVESTIGATION_ID>/agents
```

Expected jika 5 agent sudah mengirim event:

```json
[
  { "id": "browser-agent" },
  { "id": "classifier-agent" },
  { "id": "discovery-agent" },
  { "id": "extractor-agent" },
  { "id": "reporter-agent" }
]
```

Urutan dapat berbeda karena backend sorting berdasarkan nama.

Jika hasil kosong:

- Belum ada active investigation.
- Worker belum hidup.
- Worker belum mengirim heartbeat.
- `API_URL` worker salah.
- `INTERNAL_API_KEY` worker tidak cocok dengan API.
- Redis queue belum berisi job.
- Worker terhubung ke Redis yang berbeda dari API.

---

## Troubleshooting

### Operations masih kosong

Cek active investigation:

```bash
curl http://localhost:4000/api/investigations
```

Cek agent events:

```bash
curl http://localhost:4000/api/investigations/<INVESTIGATION_ID>/agent-events
```

Cek agregasi agents:

```bash
curl http://localhost:4000/api/investigations/<INVESTIGATION_ID>/agents
```

Cek log worker:

```bash
docker compose -f infra/docker/docker-compose.yml logs -f classifier-agent
docker compose -f infra/docker/docker-compose.yml logs -f extractor-agent
docker compose -f infra/docker/docker-compose.yml logs -f reporter-agent
docker compose -f infra/docker/docker-compose.yml logs -f browser-use-worker
docker compose -f infra/docker/docker-compose.yml logs -f discovery-worker
```

Penyebab umum:

- Investigation belum ada.
- Investigation belum dijalankan.
- Worker belum running.
- Worker connect ke API URL yang salah.
- Worker connect ke Redis URL yang salah.
- Internal API key salah.
- Event terkirim ke investigation berbeda.
- Browser/LLM/Exa key belum dikonfigurasi sehingga job gagal cepat.

### Agent muncul tetapi latency `n/a`

Artinya event agent ada, tetapi metadata event belum mengandung:

- `durationMs`
- `latencyMs`
- `elapsedMs`

Heartbeat normalnya tidak punya durasi job. Latency baru meaningful setelah job selesai atau event mengirim durasi.

### Throughput tidak seperti request per second

Throughput saat ini adalah jumlah event yang backend amati per agent.

Contoh:

```text
5 events observed
```

Ini berarti backend menerima 5 event runtime dari agent tersebut.

### Agent status `standby`

Status `standby` berasal dari `heartbeat`.

Maknanya:

- Worker hidup.
- Worker bisa menghubungi API.
- Worker belum sedang mengirim event job running/completed terbaru.

### Agent status `running`

Status `running` berasal dari event non-terminal seperti:

- `started`
- `progress`
- `navigation`
- `browser_action`
- `screenshot_captured`

### Agent status `completed`

Status `completed` berasal dari:

- `completed`
- `discovered`
- `classified`
- `extracted`

### Agent status `failed`

Status `failed` berasal dari:

- `failed`
- `rejected`

### Dashboard gagal fetch data

Cek env:

```env
WEB_AUTH_EMAIL=
WEB_AUTH_PASSWORD=
API_URL=
NEXT_PUBLIC_API_URL=
```

Cek login:

```bash
curl -X POST http://localhost:4000/api/auth/login \
  -H "Content-Type: application/json" \
  -d "{\"email\":\"admin@judolhunter.local\",\"password\":\"judolhunter-admin\"}"
```

PowerShell:

```powershell
curl.exe -X POST http://localhost:4000/api/auth/login `
  -H "Content-Type: application/json" `
  -d "{\"email\":\"admin@judolhunter.local\",\"password\":\"judolhunter-admin\"}"
```

### Worker tidak mengambil job

Cek Redis URL:

```env
REDIS_URL=redis://redis:6379/0
```

Untuk host manual:

```env
REDIS_URL=redis://localhost:6379/0
```

Cek queue dengan Redis CLI jika tersedia:

```bash
redis-cli -u redis://localhost:6379/0 LLEN judolhunter:crawl:jobs
redis-cli -u redis://localhost:6379/0 LLEN judolhunter:classification:jobs
redis-cli -u redis://localhost:6379/0 LLEN judolhunter:extraction:jobs
redis-cli -u redis://localhost:6379/0 LLEN judolhunter:discovery:jobs
redis-cli -u redis://localhost:6379/0 LLEN judolhunter:report:jobs
```

### Docker build lambat atau gagal

Coba build service spesifik:

```bash
docker compose -f infra/docker/docker-compose.yml build api
docker compose -f infra/docker/docker-compose.yml build web
docker compose -f infra/docker/docker-compose.yml build classifier-agent
```

Cek config compose:

```bash
docker compose -f infra/docker/docker-compose.yml config
```

### Prisma tidak menyimpan data

Cek:

```env
PRISMA_ENABLED=true
DATABASE_URL=postgresql://postgres:postgres@postgres:5432/judolhunter
```

Jika menjalankan API dari host:

```env
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/judolhunter
```

Jika menjalankan API di Docker:

```env
DATABASE_URL=postgresql://postgres:postgres@postgres:5432/judolhunter
```

---

## Catatan Batasan Saat Ini

- Operations menampilkan agent berdasarkan event yang diterima backend, bukan healthcheck container langsung.
- Jika container hidup tetapi tidak mengirim event, Operations tidak akan menampilkan agent tersebut.
- `reporter-agent` sudah tersedia sebagai runtime worker terpisah, tetapi fungsinya masih minimal dibanding classifier/extractor.
- Throughput belum dihitung sebagai rate per detik/menit; saat ini jumlah event observasi.
- Latency hanya tersedia jika worker mengirim metadata durasi.
- `.env` masih menjadi sumber utama konfigurasi worker saat startup.
- Perubahan settings via UI belum otomatis berarti semua worker runtime membaca ulang env tanpa restart.
- Discovery real membutuhkan `EXA_API_KEY`.
- Browser Use Cloud membutuhkan `BROWSER_USE_API_KEY`.
- LLM real membutuhkan provider/model/key yang valid.
- Tanpa key eksternal, beberapa flow tetap bisa memakai fallback deterministic, tetapi hasilnya tidak sama dengan full AI-assisted mode.

---

## Quick Checklist untuk Development

Sebelum menganggap sistem berjalan:

- `.env` sudah dibuat dari `.env.example`.
- `WEB_AUTH_EMAIL` dan `WEB_AUTH_PASSWORD` terisi.
- `INTERNAL_API_KEY` sama antara API dan worker.
- `REDIS_URL` benar untuk konteks Docker atau host.
- `API_URL` benar untuk konteks Docker atau host.
- `docker compose config --services` menampilkan 5 agent-related services.
- API bisa login.
- Investigation bisa dibuat.
- Worker mengirim heartbeat.
- `/api/investigations/:id/agent-events` berisi event.
- `/api/investigations/:id/agents` berisi runtime agent.
- `/dashboard/operations` tidak menampilkan fallback palsu saat event kosong.

---

## License / Usage Boundary

GamblingSweep ditujukan untuk investigasi OSINT, compliance, dan analisis defensif. Jangan gunakan sistem ini untuk:

- Mengakses sistem tanpa izin.
- Mengambil credential.
- Melakukan transaksi.
- Membantu operasional situs judi.
- Menghindari mekanisme keamanan untuk tujuan ofensif.
- Mengumpulkan data pribadi yang tidak relevan.

Gunakan hanya pada target, workflow, dan yurisdiksi yang memang diizinkan.
