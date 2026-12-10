#!/usr/bin/env bash
# One-button deploy for a single compose service on the prod droplet.
# Executed as a file (ssh bash -s). Pipes are safe here.
# Does not read ENV_FILE and does not write /opt/era-ecosystem/.env.
#
# Keep the service catalog in sync with scripts/one-button-deploy-plan.mjs.
# Only clinic is enabled.
set -euo pipefail

SERVICE="${SERVICE:-clinic}"
IMAGE_TAG="${IMAGE_TAG:-}"
DRY_RUN="${DRY_RUN:-false}"
HEALTH_TIMEOUT_SEC="${HEALTH_TIMEOUT_SEC:-180}"
ROOT="/opt/era-ecosystem"

service=""
container=""
port=""
health_path=""
database=""
database_env=""

image="${IMAGE:-}"
previous_tag="unknown"
health="not-checked"
restart_count="not-checked"
migrations_pending="not-checked"
migrations_applied="not-applied"
dump_path="none"
rollback="no"
restored_health="n/a"
env_file="unchanged"
previous_digest="none"
previous_ref="none"

resolve_catalog() {
  case "$SERVICE" in
    clinic)
      service="clinic"
      container="era-clinic"
      port="3203"
      health_path="/api/health"
      database="era_clinic"
      database_env="CLINIC_DB"
      ;;
    *)
      echo "service ${SERVICE} is not enabled for one-button deploy (enabled: clinic)" >&2
      exit 2
      ;;
  esac
}

baku_hhmm() {
  if [ "$DRY_RUN" = "true" ] && [ -n "${ONE_BUTTON_NOW_HHMM:-}" ]; then
    printf '%s\n' "$ONE_BUTTON_NOW_HHMM"
    return
  fi
  TZ=Asia/Baku date +%H:%M
}

assert_outside_rotation_window() {
  local hhmm hh mm
  hhmm="$(baku_hhmm)"
  hh="${hhmm%%:*}"
  mm="${hhmm#*:}"
  # 10# avoids octal 08/09. Window is [02:00, 02:45).
  if [ "$hh" = "02" ] && [ "$((10#$mm))" -lt 45 ]; then
    echo "refusing deploy at ${hhmm} Asia/Baku (secret rotation 02:00-02:45)" >&2
    exit 3
  fi
  echo "rotation-window=clear (${hhmm} Asia/Baku)"
}

assert_tag() {
  case "$1" in
    ""|*[!A-Za-z0-9_.-]*|[-.]*)
      echo "refusing image tag" >&2
      exit 2
      ;;
  esac
  case "$1" in
    [A-Za-z0-9_]*) ;;
    *)
      echo "refusing image tag" >&2
      exit 2
      ;;
  esac
}

print_summary() {
  echo "ONE_BUTTON service=${service:-$SERVICE}"
  echo "ONE_BUTTON image_tag=${IMAGE_TAG:-unset}"
  echo "ONE_BUTTON image=${image:-unset}"
  echo "ONE_BUTTON previous_tag=${previous_tag}"
  echo "ONE_BUTTON image_digest=${previous_digest}"
  echo "ONE_BUTTON health=${health}"
  echo "ONE_BUTTON restart_count=${restart_count}"
  echo "ONE_BUTTON migrations_pending=${migrations_pending}"
  echo "ONE_BUTTON migrations_applied=${migrations_applied}"
  echo "ONE_BUTTON dump=${dump_path}"
  echo "ONE_BUTTON rollback=${rollback}"
  echo "ONE_BUTTON restored_health=${restored_health}"
  echo "ONE_BUTTON dry_run=${DRY_RUN}"
  echo "ONE_BUTTON env_file=${env_file}"
}

on_exit() {
  local rc=$?
  trap - EXIT
  print_summary || true
  exit "$rc"
}

read_dotenv_key() {
  # Print one key from the existing droplet .env. Never print the file.
  local key="$1"
  awk -v k="$key" '
    $0 ~ "^[[:space:]]*" k "=" {
      sub("^[[:space:]]*" k "=", "")
      sub(/\r$/, "")
      gsub(/^["'\'']|["'\'']$/, "")
      print
      exit
    }
  ' .env
}

compose_with_tag() {
  local tag="$1"
  shift
  local tmp rc
  tmp="$(mktemp /tmp/era-one-button-tag.XXXXXX)"
  chmod 600 "$tmp"
  printf 'IMAGE_TAG=%s\n' "$tag" >"$tmp"
  # Shell IMAGE_TAG wins over --env-file. The temp file is not the droplet .env.
  set +e
  IMAGE_TAG="$tag" docker compose -f docker-compose.yml -f docker-compose.prod.yml \
    --env-file .env --env-file "$tmp" "$@"
  rc=$?
  set -e
  rm -f "$tmp"
  return "$rc"
}

record_previous_tag() {
  local previous_image image_id repo_digest hex
  previous_tag="none"
  previous_digest="none"
  previous_ref="none"
  if ! docker inspect "$container" >/dev/null 2>&1; then
    echo "previous container ${container} is not running"
    return
  fi
  previous_image="$(docker inspect -f '{{.Config.Image}}' "$container")"
  previous_ref="$previous_image"
  case "$previous_image" in
    *@*)
      echo "previous image has no tag; rollback target missing" >&2
      previous_tag="none"
      ;;
    *:*)
      previous_tag="${previous_image##*:}"
      assert_tag "$previous_tag"
      echo "rollback target tag=${previous_tag}"
      ;;
    *)
      previous_tag="none"
      ;;
  esac
  image_id="$(docker inspect -f '{{.Image}}' "$container")"
  repo_digest="$(docker image inspect -f '{{if .RepoDigests}}{{index .RepoDigests 0}}{{end}}' "$image_id" 2>/dev/null || true)"
  hex="${repo_digest##*@}"
  if [[ "$hex" =~ ^sha256:[0-9a-f]{64}$ ]]; then
    previous_digest="$hex"
  fi
}

# Sibling of a dump: <file>.image. Keys match formatImageSidecar in
# scripts/one-button-restore-plan.mjs. The tag and digest are the image that
# was running when the database was dumped (before migrate and compose up).
write_image_sidecar() {
  local dump="$1"
  local meta="${dump%.dump}.image"
  local tag="${previous_tag:-none}"
  local digest="${previous_digest:-none}"
  local ref="${previous_ref:-none}"
  if [ "$tag" = "unknown" ] || [ -z "$tag" ]; then
    tag="none"
  fi
  if [ "$tag" != "none" ]; then
    assert_tag "$tag"
  fi
  if [ "$digest" != "none" ] && [[ ! "$digest" =~ ^sha256:[0-9a-f]{64}$ ]]; then
    digest="none"
  fi
  case "$ref" in
    ghcr.io/[A-Za-z0-9]*)
      case "$ref" in
        *[!A-Za-z0-9_./:@-]*) ref="none" ;;
      esac
      ;;
    *) ref="none" ;;
  esac
  umask 077
  {
    printf 'service=%s\n' "$service"
    printf 'image_tag=%s\n' "$tag"
    printf 'image_digest=%s\n' "$digest"
    printf 'image_ref=%s\n' "$ref"
  } >"$meta"
  chmod 600 "$meta"
  echo "image sidecar ${meta}"
}

image_migration_names() {
  # find, not a shell glob: an unmatched glob would look like "zero migrations"
  # and skip the dump. Missing prisma/migrations is a real zero.
  docker run --rm --entrypoint sh "$image" -c '
    if [ ! -d prisma/migrations ]; then
      exit 0
    fi
    find prisma/migrations -mindepth 2 -maxdepth 2 -name migration.sql -exec dirname {} \;
  ' | while IFS= read -r dir; do
    [ -n "$dir" ] || continue
    basename "$dir"
  done | awk 'NF' | sort -u
}

database_name() {
  local from_env
  from_env="$(read_dotenv_key "$database_env" || true)"
  if [ -n "$from_env" ]; then
    printf '%s\n' "$from_env"
  else
    printf '%s\n' "$database"
  fi
}

psql_query() {
  local db="$1" sql="$2"
  docker exec -e PGDATABASE="$db" -e SQL="$sql" era-postgres \
    sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$PGDATABASE" -tA -c "$SQL"'
}

pending_migration_names() {
  local db="$1" names_file="$2" applied_file reg
  applied_file="$(mktemp /tmp/era-one-button-applied.XXXXXX)"
  if ! psql_query "$db" "SELECT 1" >/dev/null; then
    echo "database ${db} is not reachable on era-postgres" >&2
    rm -f "$applied_file"
    return 1
  fi
  reg="$(psql_query "$db" "SELECT COALESCE(to_regclass('public._prisma_migrations')::text, '')")"
  if [ -n "$reg" ]; then
    psql_query "$db" "SELECT migration_name FROM \"_prisma_migrations\" WHERE finished_at IS NOT NULL" \
      | awk 'NF' | sort -u >"$applied_file"
  else
    : >"$applied_file"
  fi
  comm -23 "$names_file" "$applied_file"
  rm -f "$applied_file"
}

take_dump() {
  local db="$1" stamp out
  stamp="$(date -u +%Y%m%dT%H%M%SZ)"
  mkdir -p /var/backups/era/one-button
  chmod 700 /var/backups/era/one-button
  out="/var/backups/era/one-button/${service}-${stamp}.dump"
  docker exec -e PGDATABASE="$db" era-postgres \
    sh -c 'pg_dump -U "$POSTGRES_USER" -d "$PGDATABASE" -Fc --no-owner --no-acl' >"$out"
  chmod 600 "$out"
  if [ ! -s "$out" ]; then
    echo "pg_dump wrote an empty file" >&2
    return 1
  fi
  if ! docker exec -i era-postgres pg_restore -l >/dev/null <"$out"; then
    rm -f "$out"
    echo "pg_dump output is not a pg_restore archive" >&2
    return 1
  fi
  write_image_sidecar "$out"
  printf '%s\n' "$out"
}

apply_migrations() {
  compose_with_tag "$IMAGE_TAG" run --rm --no-deps --entrypoint node \
    "$service" scripts/docker-migrate-deploy.mjs
}

poll_health() {
  local start now
  start="$(date +%s)"
  while true; do
    if docker exec "$container" wget -q -O /dev/null "http://127.0.0.1:${port}${health_path}"; then
      health="200"
      return 0
    fi
    now="$(date +%s)"
    if [ $((now - start)) -ge "$HEALTH_TIMEOUT_SEC" ]; then
      health="timeout"
      return 1
    fi
    sleep 5
  done
}

read_restart_count() {
  restart_count="$(docker inspect -f '{{.RestartCount}}' "$container")"
  local status
  status="$(docker inspect -f '{{.State.Status}}' "$container")"
  if [ "$restart_count" != "0" ] || [ "$status" != "running" ]; then
    echo "container ${container} status=${status} restarts=${restart_count}" >&2
    return 1
  fi
}

restore_previous() {
  if [ "$previous_tag" = "none" ] || [ "$previous_tag" = "unknown" ]; then
    echo "no previous tag; stopping ${container}" >&2
    docker stop "$container" >/dev/null 2>&1 || true
    rollback="no-target"
    restored_health="stopped"
    return
  fi
  echo "rolling back ${service} to tag ${previous_tag}"
  compose_with_tag "$previous_tag" pull "$service" || true
  if ! compose_with_tag "$previous_tag" up -d --no-deps "$service"; then
    rollback="failed"
    restored_health="up-failed"
    return
  fi
  rollback="yes"
  local saved_timeout
  saved_timeout="$HEALTH_TIMEOUT_SEC"
  HEALTH_TIMEOUT_SEC=60
  if poll_health; then
    restored_health="200"
  else
    restored_health="$health"
  fi
  health="failed"
  HEALTH_TIMEOUT_SEC="$saved_timeout"
}

deploy() {
  local db names_file pending_file pending_count prefix poll_ok
  umask 077
  cd "$ROOT"
  if [ ! -f .env ] || [ ! -f docker-compose.yml ] || [ ! -f docker-compose.prod.yml ]; then
    echo "droplet checkout at ${ROOT} is missing .env or compose files; this workflow does not create them" >&2
    exit 1
  fi
  if [ -z "${GHCR_PULL_TOKEN:-}" ] || [ -z "${GH_ACTOR:-}" ]; then
    echo "GHCR_PULL_TOKEN or GH_ACTOR is empty" >&2
    exit 1
  fi
  prefix="$(read_dotenv_key GHCR_IMAGE_PREFIX)"
  if [ -z "$prefix" ]; then
    echo "GHCR_IMAGE_PREFIX is missing from the droplet .env" >&2
    exit 1
  fi
  image="${prefix%/}/${service}:${IMAGE_TAG}"
  printf '%s' "$GHCR_PULL_TOKEN" | docker login ghcr.io -u "$GH_ACTOR" --password-stdin >/dev/null
  record_previous_tag
  compose_with_tag "$IMAGE_TAG" pull "$service"
  names_file="$(mktemp /tmp/era-one-button-migs.XXXXXX)"
  image_migration_names >"$names_file"
  db="$(database_name)"
  case "$db" in
    ""|*[!A-Za-z0-9_-]*)
      echo "refusing database name from ${database_env}" >&2
      rm -f "$names_file"
      exit 1
      ;;
  esac
  pending_file="$(mktemp /tmp/era-one-button-pending.XXXXXX)"
  pending_migration_names "$db" "$names_file" >"$pending_file"
  pending_count="$(awk 'NF' "$pending_file" | wc -l | awk '{print $1}')"
  migrations_pending="$pending_count"
  if [ "$pending_count" != "0" ]; then
    dump_path="$(take_dump "$db")"
    echo "pg_dump ${db} -> ${dump_path}"
    if ! apply_migrations; then
      migrations_applied="failed"
      echo "migrate failed; running container was not replaced; dump=${dump_path}" >&2
      rm -f "$names_file" "$pending_file"
      exit 1
    fi
    migrations_applied="$pending_count"
  else
    migrations_applied="0"
  fi
  rm -f "$names_file" "$pending_file"
  echo "pending migrations: ${pending_count}"
  if ! compose_with_tag "$IMAGE_TAG" up -d --no-deps "$service"; then
    echo "compose up failed" >&2
    restore_previous
    exit 1
  fi
  poll_ok=0
  poll_health || poll_ok=1
  read_restart_count || poll_ok=1
  if [ "$poll_ok" != "0" ]; then
    echo "health check failed for ${service}" >&2
    restore_previous
    exit 1
  fi
}

main() {
  resolve_catalog
  if [ -z "$IMAGE_TAG" ]; then
    echo "IMAGE_TAG is empty" >&2
    exit 2
  fi
  assert_tag "$IMAGE_TAG"
  assert_outside_rotation_window
  if [ "$DRY_RUN" = "true" ]; then
    if [ -z "$image" ]; then
      image="ghcr.io/<owner>/<repository>/${service}:${IMAGE_TAG}"
    fi
    previous_tag="recorded-on-droplet"
    previous_digest="recorded-on-droplet"
    health="not-checked"
    restart_count="not-checked"
    migrations_pending="checked-on-droplet"
    migrations_applied="not-applied"
    dump_path="none"
    rollback="no"
    echo "plan: no SSH and no docker"
    echo "plan: do not write .env or ENV_FILE"
    echo "plan: record current ${container} tag, then pull ${image}"
    echo "plan: if prisma migrations are pending, pg_dump ${database} (${database_env}), write image tag and digest beside the dump, then apply from the new image"
    echo "plan: docker compose -f docker-compose.yml -f docker-compose.prod.yml --env-file .env up -d --no-deps ${service}"
    echo "plan: GET http://127.0.0.1:${port}${health_path} for ${HEALTH_TIMEOUT_SEC}s and require restart count 0"
    echo "plan: on failure, compose up the previous tag and fail the job"
    exit 0
  fi
  deploy
}

trap on_exit EXIT
main
