#!/usr/bin/env bash
# Dental Appointment System — Holiday MVP
# Owner: DevOps. Logical backup of the PostgreSQL database (custom format).
#
# Usage:
#   DATABASE_URL=postgresql://user:pass@host:5432/db ./infra/scripts/backup.sh
#   ./infra/scripts/backup.sh --label pre-deploy-v0.3.0
#   BACKUP_DIR=/var/backups/dental RETENTION_DAYS=30 ./infra/scripts/backup.sh
#
# Connection: DATABASE_URL (Prisma-style "?schema=..." query params are stripped),
# or standard libpq PGHOST/PGPORT/PGUSER/PGPASSWORD/PGDATABASE variables.
#
# Output (in BACKUP_DIR, default ./infra/backups):
#   dental-<db>-<UTC timestamp>[-<label>][-<n>].dump   pg_dump -Fc archive
#   dental-<db>-<UTC timestamp>[-<label>].dump.sha256    SHA-256 checksum
#
# Exit codes: 0 ok | 1 usage/config error | 2 missing tool | 3 dump failed
#             4 archive verification failed | 5 checksum failed
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-./infra/backups}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
LABEL=""

log()  { printf '%s [backup] %s\n' "$(date -u +'%Y-%m-%dT%H:%M:%SZ')" "$*" >&2; }
die()  { local code="$1"; shift; log "ERROR: $*"; exit "$code"; }

usage() {
  sed -n '2,20p' "$0" | sed 's/^# \{0,1\}//'
}

while [ $# -gt 0 ]; do
  case "$1" in
    --label) [ $# -ge 2 ] || die 1 "--label requires a value"; LABEL="$2"; shift 2 ;;
    --label=*) LABEL="${1#--label=}"; shift ;;
    -h|--help) usage; exit 0 ;;
    *) die 1 "unknown argument: $1 (see --help)" ;;
  esac
done

if [ -n "$LABEL" ]; then
  [[ "$LABEL" =~ ^[A-Za-z0-9._-]+$ ]] || die 1 "--label may only contain letters, digits, '.', '_' and '-'"
fi
[[ "$RETENTION_DAYS" =~ ^[0-9]+$ ]] || die 1 "RETENTION_DAYS must be a non-negative integer (got '$RETENTION_DAYS')"

for tool in pg_dump pg_restore sha256sum; do
  command -v "$tool" >/dev/null 2>&1 || die 2 "required tool not found: $tool"
done

# Resolve connection target.
CONN=()
DB_NAME=""
if [ -n "${DATABASE_URL:-}" ]; then
  # libpq does not understand Prisma's ?schema= parameter; drop the query string.
  CLEAN_URL="${DATABASE_URL%%\?*}"
  CONN=(--dbname="$CLEAN_URL")
  DB_NAME="${CLEAN_URL##*/}"
else
  [ -n "${PGDATABASE:-}" ] || die 1 "set DATABASE_URL or PGDATABASE (plus PG* vars)"
  DB_NAME="$PGDATABASE"
fi
DB_NAME="${DB_NAME:-db}"

umask 077   # backups contain patient data: owner-only permissions
mkdir -p "$BACKUP_DIR"

TS="$(date -u +'%Y%m%dT%H%M%SZ')"
BASE="dental-${DB_NAME}-${TS}${LABEL:+-$LABEL}"
# Never overwrite an existing backup (e.g. two runs within the same second):
# append a numeric suffix until the name is free.
if [ -e "${BACKUP_DIR}/${BASE}.dump" ]; then
  n=2
  while [ -e "${BACKUP_DIR}/${BASE}-${n}.dump" ]; do n=$((n + 1)); done
  BASE="${BASE}-${n}"
fi
OUT="${BACKUP_DIR}/${BASE}.dump"
TMP="${OUT}.partial"
trap 'rm -f "$TMP"' EXIT

log "starting pg_dump (custom format) of database '${DB_NAME}' -> ${OUT}"
if ! pg_dump --format=custom --compress=6 --no-owner --no-privileges "${CONN[@]}" --file="$TMP"; then
  die 3 "pg_dump failed"
fi
mv "$TMP" "$OUT"

# Verify the archive is readable and contains the critical objects.
LIST="$(pg_restore --list "$OUT")" || die 4 "pg_restore --list could not read ${OUT}"
ENTRIES="$(printf '%s\n' "$LIST" | grep -c '^[0-9]' || true)"
[ "$ENTRIES" -gt 0 ] || die 4 "archive ${OUT} contains no objects"
if ! printf '%s\n' "$LIST" | grep -q 'TABLE DATA public appointments'; then
  log "WARNING: archive has no 'TABLE DATA public appointments' entry (schema not migrated yet?)"
fi
if ! printf '%s\n' "$LIST" | grep -q 'btree_gist'; then
  log "WARNING: archive does not list the btree_gist extension"
fi
log "archive verified: ${ENTRIES} objects listed by pg_restore --list"

( cd "$BACKUP_DIR" && sha256sum "$(basename "$OUT")" > "$(basename "$OUT").sha256" ) || die 5 "failed to write checksum"
( cd "$BACKUP_DIR" && sha256sum --check --quiet "$(basename "$OUT").sha256" ) || die 5 "checksum verification failed"
log "checksum written: ${OUT}.sha256"

# Retention pruning (0 disables pruning). Only touches this script's own files.
if [ "$RETENTION_DAYS" -gt 0 ]; then
  PRUNED=0
  while IFS= read -r -d '' old; do
    rm -f -- "$old" "${old}.sha256"
    log "pruned expired backup: $old"
    PRUNED=$((PRUNED + 1))
  done < <(find "$BACKUP_DIR" -maxdepth 1 -type f -name 'dental-*.dump' -mtime +"${RETENTION_DAYS}" -print0)
  log "retention: kept backups newer than ${RETENTION_DAYS} day(s); pruned ${PRUNED}"
else
  log "retention pruning disabled (RETENTION_DAYS=0)"
fi

SIZE="$(du -h "$OUT" | cut -f1)"
log "backup complete: ${OUT} (${SIZE})"
printf '%s\n' "$OUT"
