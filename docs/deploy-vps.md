# Deploy VPS via GitHub Actions

Workflow: `.github/workflows/deploy-vps.yml`.

Build runs on GitHub Actions, pushes images to GHCR, then the VPS only pulls images and restarts Docker Compose. This keeps the VPS disk and CPU usage lower than building directly on the server.

## GitHub Secrets

Set these in `Settings -> Secrets and variables -> Actions -> Secrets`:

```env
VPS_HOST=202.10.36.128
VPS_USER=gamblingsweep
VPS_PASSWORD=<vps ssh password>
```

Add the full production environment as one multiline secret named `PROD_ENV_FILE`:

```env
POSTGRES_USER=postgres
POSTGRES_PASSWORD=<strong password>
POSTGRES_DB=judolhunter

S3_ACCESS_KEY=<strong minio user>
S3_SECRET_KEY=<strong minio password>
S3_BUCKET=evidence-screenshots
S3_REGION=us-east-1

JWT_SECRET=<strong jwt secret>
INTERNAL_API_KEY=<strong internal api key>

APP_URL=http://202.10.36.128:8088
API_URL=http://202.10.36.128:4088
NEXT_PUBLIC_API_URL=http://202.10.36.128:4088

EXA_API_KEY=
GOOGLE_API_KEY=
OPENAI_API_KEY=
LLM_PROVIDER=google
LLM_MODEL=
AI_LLM_ENABLED=false
LLM_API_BASE_URL=
LLM_TIMEOUT_SECONDS=30

BROWSER_USE_MODE=local
BROWSER_USE_API_KEY=
BROWSER_HEADLESS=true
BROWSER_TIMEOUT_SECONDS=30
BROWSER_MAX_STEPS=60
BROWSER_SCREENSHOT_BUCKET=evidence-screenshots

AUTONOMOUS_MODE_ENABLED=false
AUTONOMOUS_INTERVAL_MINUTES=60
AUTONOMOUS_MAX_KEYWORDS_PER_RUN=8
AUTONOMOUS_MAX_INVESTIGATIONS_PER_DAY=24
AUTONOMOUS_SEED_KEYWORDS=qris slot,deposit dana,bonus new member,admin whatsapp slot,daftar slot qris

AUTH_ADMIN_EMAIL=admin@judolhunter.local
AUTH_ADMIN_PASSWORD=<strong admin password>
AUTH_SUPERVISOR_EMAIL=supervisor@judolhunter.local
AUTH_SUPERVISOR_PASSWORD=<strong supervisor password>
AUTH_ANALYST_EMAIL=analyst@judolhunter.local
AUTH_ANALYST_PASSWORD=<strong analyst password>
AUTH_INVESTIGATOR_EMAIL=investigator@judolhunter.local
AUTH_INVESTIGATOR_PASSWORD=<strong investigator password>
WEB_AUTH_EMAIL=admin@judolhunter.local
WEB_AUTH_PASSWORD=<strong admin password>
ANONYMIZED_TELEMETRY=false
```

Do not commit real `.env` or VPS passwords.

## GitHub Variables

Optional variables in `Settings -> Secrets and variables -> Actions -> Variables`:

```env
WEB_HOST_PORT=8088
API_HOST_PORT=4088
MINIO_HOST_PORT=9088
MINIO_CONSOLE_HOST_PORT=9089
```

The default ports avoid common conflicts with local development ports `3000`, `4000`, `5432`, `6379`, `9000`, and `9001`. Postgres and Redis are not exposed publicly in production Compose.

## VPS Prerequisites

Run once on the VPS:

```sh
mkdir -p /home/gamblingsweep/judolhunter
docker --version
docker compose version
```

If Docker is missing, install Docker Engine plus the Compose plugin first.

## Deploy

Push to `main`, or run `Build and deploy VPS` manually from GitHub Actions.

Default app URLs:

- Web: `http://202.10.36.128:8088`
- API: `http://202.10.36.128:4088`

The workflow checks configured host ports before restart. If a port is already owned by a different container or host process, deployment fails before replacing the stack.

## Storage Cleanup

Every deploy runs:

```sh
docker image prune -f
docker builder prune -af --filter 'until=24h'
```

This removes dangling images and older BuildKit cache while keeping recent cache and named volumes for Postgres, Redis, and MinIO data.
