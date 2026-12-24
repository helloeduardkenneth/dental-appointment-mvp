# Monitoring & Alerting Checklist — `/api/v1/health` and Runtime Guardrails (Holiday MVP)

**Owner:** DevOps · **Collaborators:** Software Engineer (endpoint implementation), QA Tester, Pentester, Database Engineer

---

## 1. Health endpoint contract (proposed — to confirm with Software Engineer)

`GET /api/v1/health` — public, no auth, **no caching** (`Cache-Control: no-store`), must not leak connection strings, hostnames, stack traces or SQL errors.

Checks performed server-side (each with a short timeout, e.g. 2 s; overall < 3 s):
1. **DB connectivity:** `SELECT 1` through Prisma.
2. **Extension readiness:** `btree_gist` present in `pg_extension`.
3. **Migration readiness:** no rows in `_prisma_migrations` with `finished_at IS NULL` or `rolled_back_at IS NOT NULL`, and the count of applied migrations equals the number of migration folders shipped with the release (no pending migrations).
4. **Constraint readiness (cheap catalog lookup):** `appointments_no_dentist_overlap_excl` exists.

Healthy → **HTTP 200**:
```json
{
  "data": {
    "status": "ok",
    "version": "<APP_VERSION>",
    "checks": { "database": "ok", "btreeGist": "ok", "migrations": "ok", "exclusionConstraint": "ok" },
    "latencyMs": { "database": 4 }
  },
  "meta": { "requestId": "uuid", "clinicTimezone": "Asia/Manila" }
}
```

Unhealthy → **HTTP 503**, same shape with `"status": "degraded"` and the failing check set to `"fail"` (generic reason only). If the DB is unreachable, skip dependent checks and mark them `"unknown"`.

Optional split (recommended if the host supports it): `/api/v1/health/live` (process up, no DB) for liveness/restarts, and `/api/v1/health` as readiness. Avoid restart loops caused by a DB outage.

---

## 2. Uptime checks

- [ ] External HTTPS monitor on `GET /api/v1/health` every 1 minute (holiday period) from ≥ 2 regions.
- [ ] Alert when status ≠ 200 or latency > 3 s for **2 consecutive checks**.
- [ ] Alert when TLS certificate expires in < 14 days.
- [ ] Response body assertion: `data.status == "ok"` (catches 200 responses from a misconfigured proxy/error page).
- [ ] Keyword check that `checks.exclusionConstraint` is `ok` — a missing exclusion constraint is a silent double-booking risk.
- [ ] Synthetic business check every 15 min (optional): `GET /api/v1/services` returns 200 and non-empty `data`.

---

## 3. Structured logging & request correlation

- [ ] JSON logs to stdout (platform log drain); fields: `timestamp` (UTC ISO), `level`, `requestId`, `method`, `route` (templated, e.g. `/api/v1/appointments/:id`), `status`, `durationMs`, `userId` (UUID only), `errorCode`.
- [ ] `requestId` generated per request (or taken from a trusted `X-Request-Id`), returned in the response envelope `meta.requestId` / `error.requestId` and in the `X-Request-Id` header.
- [ ] **Never log** passwords, session tokens or cookies, `password_hash`, `SESSION_SECRET`, `DATABASE_URL`, full request bodies containing `notes`, phone numbers or emails. Pentester to verify.
- [ ] Log DB conflicts distinctly: SQLSTATE `23P01` → `SLOT_CONFLICT` (expected business outcome, `warn`/`info`, not `error`), so error-rate alerts are not polluted.
- [ ] Log slow queries (> 500 ms) and Prisma connection-pool timeouts.
- [ ] Log retention ≥ 14 days for the holiday period.

---

## 4. Alert thresholds (initial; tune after first week of traffic)

| Signal | Warning | Critical / page | Notes |
|---|---|---|---|
| `/api/v1/health` availability | 1 failed check | 2 consecutive failures or < 99.5% over 1 h | Uptime monitor |
| HTTP 5xx rate (excl. 4xx business errors) | > 1% over 5 min | > 5% over 5 min, or any 5xx burst > 20/min | 409/422 are expected outcomes |
| p95 latency — read endpoints (availability, appointments list) | > 500 ms over 10 min | > 1.5 s over 10 min | Availability does 3 batched queries |
| p95 latency — booking mutations (POST/PATCH appointments) | > 800 ms over 10 min | > 2 s over 10 min | Includes `FOR UPDATE` dentist row lock; watch lock waits |
| `429 RATE_LIMITED` spike | > 50/min | > 200/min | Possible abuse; Pentester review |
| `401` on `/auth/login` spike | > 30/min from one IP | > 100/min | Credential stuffing signal |
| DB connections / pool usage | > 70% of `max_connections` | > 90% or pool timeout errors | Keep Prisma `connection_limit` small |
| DB CPU | > 70% for 15 min | > 90% for 10 min | |
| DB storage | > 70% used | > 85% used | |
| DB lock waits / deadlocks | any deadlock | repeated deadlocks | Check deterministic lock ordering |
| Backup freshness | newest verified backup > 26 h | > 48 h, or pre-deploy backup missing | `backup.sh` exit code ≠ 0 alerts |
| Exclusion constraint / trigger missing | — | immediately | From health check or post-deploy verification |
| App memory / restarts | > 80% memory | restart loop (> 3 restarts / 15 min) | |

Routing: Critical → on-call DevOps (and CEO for Sev-1 during clinic hours 09:00–18:00 Asia/Manila, Mon–Sat). Warning → team channel / daily digest.

---

## 5. Runtime cost & performance guardrails (holiday MVP traffic)

- [ ] Single deployable (Next.js) — no extra API server, proxy or Redis for MVP (per ADR-001).
- [ ] Smallest DB tier that meets p95 targets; enable storage autoscaling cap and billing alert at e.g. 80% of the monthly budget.
- [ ] Connection pooling: set Prisma `connection_limit` (e.g. 5–10 per instance) and cap instance count so total connections stay < 80% of `max_connections`; use the provider pooler if serverless.
- [ ] Health checks must be cheap (catalog lookups + `SELECT 1`); do not run `COUNT(*)` on large tables.
- [ ] Availability endpoint keeps to 3 batched queries (no per-slot queries); alert if its query count/latency regresses.
- [ ] Rate limits per blueprint: auth 10/min/IP, booking mutations 20/min/user (in-process limiter — resets on restart and is per-instance; acceptable for single-instance MVP).
- [ ] Log volume guardrail: `info` level in production; sample or downgrade high-volume 2xx access logs if egress costs rise.
- [ ] Preview/staging environments auto-suspend when idle; delete stale preview databases weekly.
- [ ] Backups: compressed custom format, `RETENTION_DAYS=14`, lifecycle rule on object storage to expire older copies.
- [ ] Review usage/cost dashboard twice weekly during the holiday window.

---

## 6. Deploy & incident readiness

- [ ] Pre-deploy backup gate enforced (see `rollback.md` §2).
- [ ] Previous release tag recorded for fast app rollback.
- [ ] Restore drill completed before launch and results recorded.
- [ ] Dashboards: health status, request rate, 5xx rate, p95 by route, DB connections, storage, backup age.
- [ ] On-call contact list and escalation path (DevOps → CEO → EK) documented.
