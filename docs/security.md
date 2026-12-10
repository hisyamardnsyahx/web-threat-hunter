# Security

## URL and Browser Safety

The Browser Use worker rejects URLs before navigation when they resolve to:

- `localhost`
- `127.0.0.0/8`
- `0.0.0.0`
- RFC1918 private ranges
- link-local ranges
- loopback IPv6
- cloud metadata IP `169.254.169.254`

Workers only collect public page evidence relevant to investigation context. They must not enter credentials, personal information, or payment instructions.

## Evidence Handling

- Evidence records include source domain, source agent, timestamp, confidence, status, and screenshot linkage.
- Screenshot and report files are hashed.
- Sensitive configuration comes from environment variables.
- The local MVP keeps a demo in-memory read model by default.
- Set `PRISMA_ENABLED=true` to mirror investigations, targets, crawl pages, screenshots, reports, events, audit logs, and settings into PostgreSQL through Prisma.
- Production should replace the static local auth users with password hashes in PostgreSQL and row-level authorization checks.

## API Controls

- DTOs use validation.
- CORS is explicit.
- Helmet and rate limiting are enabled in the API service.
- Operators authenticate through `POST /api/auth/login` and receive a signed bearer token.
- RBAC guards protect investigation mutations, evidence/target status changes, report exports, settings, and audit logs.
- Worker callbacks require `x-internal-api-key` so Browser Use agents can submit evidence without exposing operator tokens.
- The bundled static users are for local MVP operation; production should move user records and password hashes into PostgreSQL.
