# Backup & Rollback Runbook — Dental Appointment System (Holiday MVP)

**Owner:** DevOps · **Reviewers:** Database Engineer (DB steps), Software Engineer (app release)
**Applies to:** staging and production PostgreSQL 16 + the single Next.js deployable (`apps/web`, `/api/v1/*`).

---

## 0. Non-negotiable rules

1. **Never run `prisma db push`** in staging or production (or to "fix" a failed migration). It syncs the schema to `schema.prisma` and **silently drops** objects Prisma's DSL cannot express: the `btree_gist` exclusion constraints (`appointments_no_dentist_overlap_excl`, `working_hours_no_overlap_excl`), the `trg_appointments_set_blocked_until` trigger, CHECK constraints, partial and functional indexes (`users_email_lower_uq`), and `ON DELETE RESTRICT` intent. Losing the exclusion constraint re-opens double-booking.
2. **Schema changes are applied only with `prisma migrate deploy`**, from committed migration folders produced by `prisma migrate dev --create-only` plus the hand-written raw SQL (see `data-layer-spec.md` §3.3).
3. **Every production deploy that includes a migration starts with a verified backup** (Section 2). No verified backup = no deploy.
4. **Preserve clinical history.** `appointments` uses `ON DELETE RESTRICT`; never `TRUNCATE`/`DELETE` appointments, audit-relevant rows, or `sessions` history to "clean up" during a rollback. Cancel via status transitions instead.
5. **Never edit `_prisma_migrations` by hand** except via the documented `prisma migrate resolve` commands (Section 5.3).

---

## 1. Backup strategy

| Layer | Mechanism | Frequency | Retention | Owner |
|---|---|---|---|---|
| Logical snapshot | `infra/scripts/backup.sh` (`pg_dump -Fc` + `.sha256` + `pg_restore --list` check) | Daily (off-peak, e.g. 02:00 Asia/Manila = 18:00 UTC previous day) + **before every deploy with migrations** | `RETENTION_DAYS` (default 14) | DevOps |
| Point-in-time recovery | Managed PostgreSQL PITR / continuous WAL archiving (per data-layer spec §3.3) | Continuous | Provider default (≥ 7 days) | DevOps + DB Engineer |
| Restore drill | Restore latest dump into a scratch DB and run Section 7 checks | Before launch, then monthly | — | DevOps + QA |

```bash
# Daily / manual backup
DATABASE_URL="$DATABASE_URL" BACKUP_DIR=/var/backups/dental RETENTION_DAYS=14 \
  ./infra/scripts/backup.sh

# Pre-deploy backup with a release label
./infra/scripts/backup.sh --label pre-deploy-<release-tag>
```

Backups contain patient data (names, emails, phones, notes): store encrypted, access-restricted, and never commit them to git (`infra/backups/` must be in `.gitignore`).

Schedule the daily job with the platform scheduler (cron / GitHub Actions `schedule` / managed backup). Alert if the newest backup is older than 26 hours (see `monitoring-checklist.md`).

---

## 2. Pre-deploy gate (release checklist)

- [ ] CI green on the release commit: lint, typecheck, domain unit tests, migrations + integration tests on PostgreSQL 16, `next build`.
- [ ] Release tag recorded, and the **currently deployed** tag/commit recorded as the rollback target.
- [ ] `prisma migrate status` on the target DB shows only the expected pending migrations.
- [ ] Migration SQL reviewed by Database Engineer; confirmed additive/expand-contract where possible, and confirmed it contains `CREATE EXTENSION IF NOT EXISTS btree_gist;` where required.
- [ ] Pre-deploy backup taken and verified:
  ```bash
  DUMP=$(./infra/scripts/backup.sh --label pre-deploy-<release-tag>)
  ( cd "$(dirname "$DUMP")" && sha256sum --check "$(basename "$DUMP").sha256" )
  pg_restore --list "$DUMP" | grep -E 'btree_gist|appointments_no_dentist_overlap_excl|trg_appointments_set_blocked_until'
  ```
- [ ] Backup copied off the deploy host (object storage) before continuing.
- [ ] Note the deploy start time (UTC) — needed if PITR is chosen later.

---

## 3. Deploy procedure

1. Put the app in maintenance / stop writes if the migration is not backward compatible (rare for MVP; otherwise rolling deploy).
2. Take the pre-deploy backup (Section 2).
3. Apply migrations: `pnpm --filter @dental/db exec prisma migrate deploy`
4. `pnpm --filter @dental/db exec prisma migrate status` → must report "Database schema is up to date!".
5. Verify DB invariants (Section 7, DB checks).
6. Deploy the new app release.
7. Verify `GET /api/v1/health` returns `200` (Section 7) and run the QA smoke test (login, availability, book, conflict → 409, cancel).

---

## 4. Application rollback (no migration involved, or migration backward compatible)

Use when the new release has a bug but the schema did not change, or the migration only **added** tables/columns/indexes the previous release ignores.

1. Redeploy the previously recorded release tag/commit (platform "rollback to previous deployment" or rebuild that tag).
2. **Do not touch the database.**
3. Verify `/api/v1/health` → `200`, then QA smoke test.
4. If the previous release errors on the new schema (e.g. it selects a dropped/renamed column), this was not backward compatible → go to Section 5.

Target: rollback decision + redeploy within 15 minutes of detecting a Sev-1 regression.

---

## 5. Database migration rollback policy

Prisma has **no automatic down migrations**. Choose in this order:

### 5.1 Forward-fix (preferred)
Write a new migration that corrects the problem (e.g. re-create a dropped constraint, fix a default), review with Database Engineer, run through CI, deploy with `prisma migrate deploy`. Data written since the deploy is preserved. Use whenever the DB is consistent and the fix is small.

### 5.2 Restore from the pre-deploy dump (last resort, destructive to recent writes)
Use only when the migration corrupted data/constraints and forward-fix is not feasible quickly. **All bookings, reschedules, cancellations, registrations and sessions created after the backup are lost** unless replayed. Requires CEO → EK approval for production.

```bash
# 0. Stop the app / block writes (maintenance mode). Record incident time (UTC).
# 1. Safety net: snapshot the CURRENT (broken) state before overwriting anything.
./infra/scripts/backup.sh --label pre-restore-incident-<id>

# 2. Verify the pre-deploy dump.
( cd "$BACKUP_DIR" && sha256sum --check dental-<db>-<ts>-pre-deploy-<tag>.dump.sha256 )
pg_restore --list "$BACKUP_DIR/dental-<db>-<ts>-pre-deploy-<tag>.dump" > /dev/null

# 3a. Preferred: restore into a NEW database, verify, then swap connection strings.
createdb  "$RESTORE_ADMIN_URL/dental_mvp_restore"
pg_restore --dbname="$RESTORE_ADMIN_URL/dental_mvp_restore" --no-owner --no-privileges \
  --exit-on-error "$BACKUP_DIR/dental-<db>-<ts>-pre-deploy-<tag>.dump"
#    run Section 7 DB checks against dental_mvp_restore, then point DATABASE_URL at it.

# 3b. Alternative: in-place restore (drops and recreates objects in the same DB).
pg_restore --dbname="$CLEAN_DATABASE_URL" --clean --if-exists --no-owner --no-privileges \
  --exit-on-error "$BACKUP_DIR/dental-<db>-<ts>-pre-deploy-<tag>.dump"
```

Notes:
- Strip Prisma's `?schema=public` from URLs passed to `pg_restore`/`psql`.
- Use `pg_dump`/`pg_restore` **version ≥ server major version** (16+).
- Creating `btree_gist` requires sufficient privileges; on managed Postgres use the provider's admin role. If the extension is missing after restore, run `infra/postgres/init/01-extensions.sql`.
- If PITR is enabled and the incident window is known, PITR to just before the deploy can lose less data than the dump; DB Engineer + DevOps decide together.

### 5.3 Failed migration (`migrate deploy` errored midway)
1. Inspect: `prisma migrate status` and
   `SELECT migration_name, started_at, finished_at, rolled_back_at, logs FROM _prisma_migrations ORDER BY started_at;`
2. Prisma wraps each migration in a transaction on PostgreSQL, so a failed migration is normally fully rolled back. Fix forward with a corrected migration if the failure was in SQL.
3. If `_prisma_migrations` records a failed migration that blocks deploys:
   - after confirming the migration's changes were **not** applied: `prisma migrate resolve --rolled-back <migration_name>`
   - after confirming they **were** applied manually/completely: `prisma migrate resolve --applied <migration_name>`
   - Database Engineer must confirm which case applies before running either.
4. Never use `prisma db push` or `prisma migrate reset` on staging/production (`reset` drops all data).

### 5.4 After any DB rollback
- Redeploy the app release that matches the restored schema (the previously recorded tag).
- Run `prisma migrate status`; the restored `_prisma_migrations` table (included in the dump) must match the checked-out migrations of that release.
- Re-create sessions are invalidated only if restored to an older point; users simply log in again (acceptable).

---

## 6. Invariants that must survive every rollback

- `btree_gist` extension installed.
- `appointments_no_dentist_overlap_excl` — `EXCLUDE USING gist (dentist_id WITH =, tstzrange(starts_at, blocked_until, '[)') WITH &&) WHERE (status IN ('PENDING','CONFIRMED'))`.
- `working_hours_no_overlap_excl` exclusion constraint.
- `trg_appointments_set_blocked_until` trigger on `appointments`.
- `users_email_lower_uq` unique index, CHECK constraints, `ON DELETE RESTRICT` FKs on `appointments`.
- Appointment history and statuses intact (no deletions).

---

## 7. Post-rollback verification

**Database checks** (strip `?schema=` from the URL):
```sql
SELECT 1;
SELECT extname, extversion FROM pg_extension WHERE extname = 'btree_gist';
SELECT conname, pg_get_constraintdef(oid) FROM pg_constraint WHERE contype = 'x' ORDER BY conname;
SELECT tgname FROM pg_trigger WHERE tgname = 'trg_appointments_set_blocked_until' AND NOT tgisinternal;
SELECT indexname FROM pg_indexes WHERE indexname = 'users_email_lower_uq';
SELECT migration_name, finished_at, rolled_back_at FROM _prisma_migrations ORDER BY started_at;
SELECT status, count(*) FROM appointments GROUP BY status;
SELECT count(*) FROM appointments WHERE blocked_until <> ends_at + make_interval(mins => buffer_min);  -- expect 0
```

**Optional integrity probe (staging only):** attempt to insert two overlapping `PENDING` appointments for the same dentist inside a transaction and confirm SQLSTATE `23P01`, then `ROLLBACK`.

**Application checks:**
- `GET /api/v1/health` → HTTP `200` with DB reachable, `btree_gist` present, no pending migrations.
- `GET /api/v1/services`, `GET /api/v1/dentists` → `200`.
- Login as patient and dentist; `GET /api/v1/auth/me` → `200`; cookie flags `HttpOnly; Secure; SameSite=Lax`.
- Availability for a known dentist/date returns slots on the 15-minute grid in `Asia/Manila`.
- QA smoke/regression pass; Pentester spot-check if the rollback touched auth.

**Record:** incident id, cause, rollback path chosen (app-only / forward-fix / restore / PITR), backup file used, data-loss window, verification results, follow-ups.
