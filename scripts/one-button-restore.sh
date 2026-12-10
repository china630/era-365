#!/usr/bin/env bash
# Restore the clinic database from a dump in /var/backups/era/one-button.
# Executed as a file (ssh bash -s). Pipes are safe here.
# Does not read ENV_FILE and does not write /opt/era-ecosystem/.env.
#
# Backup names and the .image sidecar keys match scripts/one-button-restore-plan.mjs.
# Only clinic is enabled. Other databases and containers are not stopped or restored.
set -euo pipefail

SERVICE="${SERVICE:-clinic}"
BACKUP_FILE="${BACKUP_FILE:-}"
ROLLBACK_IMAGE="${ROLLBACK_IMAGE:-false}"
DRY_RUN="${DRY_RUN:-false}"
HEALTH_TIMEOUT_SEC="${HEALTH_TIMEOUT_SEC:-180}"
ROOT="/opt/era-ecosystem"
BACKUP_DIR="/var/backups/era/one-button"

service=""
container=""
port=""
health_path=""
database=""
database_env=""

backup="unset"
safety_dump="none"
image_tag="n/a"
image_digest="n/a"
health="not-checked"
restart_count="not-checked"
env_file="unchanged"
running_tag="none"
running_digest="none"
running_ref="none"
sidecar_tag=""
sidecar_digest="none"
ghcr_prefix=""
dump_file=""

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
      echo "service ${SERVICE} is not enabled for one-button restore (enabled: clinic)" >&2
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
    echo "refusing restore at ${hhmm} Asia/Baku (secret rotation 02:00-02:45)" >&2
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

assert_backup_name() {
  if [[ ! "$1" =~ ^clinic-[A-Za-z0-9][A-Za-z0-9_.-]{0,120}\.dump$ ]]; then
    echo "refusing backup name" >&2
    exit 2
  fi
}

assert_timeout() {
  case "$HEALTH_TIMEOUT_SEC" in
    ''|*[!0-9]*)
      echo "HEALTH_TIMEOUT_SEC must be numeric" >&2
      exit 2
      ;;
  esac
}

print_summary() {
  echo "ONE_BUTTON service=${service:-$SERVICE}"
  echo "ONE_BUTTON backup=${backup}"
  echo "ONE_BUTTON safety_dump=${safety_dump}"
  echo "ONE_BUTTON rollback_image=${ROLLBACK_IMAGE}"
  echo "ONE_BUTTON image_tag=${image_tag}"
  echo "ONE_BUTTON image_digest=${image_digest}"
  echo "ONE_BUTTON health=${health}"
  echo "ONE_BUTTON restart_count=${restart_count}"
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

assert_ghcr_prefix() {
  case "$1" in
    ghcr.io/[A-Za-z0-9]*) ;;
    *)
      echo "GHCR_IMAGE_PREFIX is missing or not a ghcr.io path" >&2
      exit 1
      ;;
  esac
  case "$1" in
    *[!A-Za-z0-9_./:-]*|*//*)
      echo "GHCR_IMAGE_PREFIX is not a usable registry path" >&2
      exit 1
      ;;
  esac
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

database_name() {
  local from_env
  from_env="$(read_dotenv_key "$database_env" || true)"
  if [ -n "$from_env" ]; then
    printf '%s\n' "$from_env"
  else
    printf '%s\n' "$database"
  fi
}

capture_running_image() {
  local previous_image image_id repo_digest hex
  running_tag="none"
  running_digest="none"
  running_ref="none"
  if ! docker inspect "$container" >/dev/null 2>&1; then
    echo "container ${container} is not present" >&2
    return 1
  fi
  previous_image="$(docker inspect -f '{{.Config.Image}}' "$container")"
  running_ref="$previous_image"
  case "$previous_image" in
    *@*)
      running_tag="none"
      ;;
    *:*)
      running_tag="${previous_image##*:}"
      ;;
    *)
      running_tag="none"
      ;;
  esac
  if [ "$running_tag" != "none" ]; then
    assert_tag "$running_tag"
  fi
  image_id="$(docker inspect -f '{{.Image}}' "$container")"
  repo_digest="$(docker image inspect -f '{{if .RepoDigests}}{{index .RepoDigests 0}}{{end}}' "$image_id" 2>/dev/null || true)"
  hex="${repo_digest##*@}"
  if [[ "$hex" =~ ^sha256:[0-9a-f]{64}$ ]]; then
    running_digest="$hex"
  fi
}

write_image_sidecar() {
  local dump="$1" tag="$2" digest="$3" ref="$4"
  local meta="${dump%.dump}.image"
  if [ "$tag" != "none" ]; then
    assert_tag "$tag"
  fi
  if [ "$digest" != "none" ] && [[ ! "$digest" =~ ^sha256:[0-9a-f]{64}$ ]]; then
    echo "refusing image digest" >&2
    return 1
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
}

list_and_choose() {
  local -a rows=()
  local -a valid=()
  local row epoch rest size name when found one
  if [ ! -d "$BACKUP_DIR" ]; then
    echo "clinic dumps in ${BACKUP_DIR} (name, size, date):"
    echo "no clinic dump in ${BACKUP_DIR}" >&2
    exit 1
  fi
  mapfile -t rows < <(find "$BACKUP_DIR" -maxdepth 1 -type f -name 'clinic-*.dump' -printf '%T@ %s %f\n' | sort -k1,1n -k3,3)
  echo "clinic dumps in ${BACKUP_DIR} (name, size, date):"
  for row in "${rows[@]}"; do
    [ -n "$row" ] || continue
    epoch="${row%% *}"
    rest="${row#* }"
    size="${rest%% *}"
    name="${rest#* }"
    epoch="${epoch%%.*}"
    case "$epoch" in
      ''|*[!0-9]*)
        echo "skipping a dump with an unreadable date" >&2
        continue
        ;;
    esac
    case "$size" in
      ''|*[!0-9]*)
        echo "skipping a dump with an unreadable size" >&2
        continue
        ;;
    esac
    if [[ ! "$name" =~ ^clinic-[A-Za-z0-9][A-Za-z0-9_.-]{0,120}\.dump$ ]]; then
      echo "skipping a dump whose name is not a clinic backup file" >&2
      continue
    fi
    when="$(date -u -d "@${epoch}" +%Y-%m-%dT%H:%M:%SZ)"
    printf 'BACKUP name=%s size=%s date=%s\n' "$name" "$size" "$when"
    valid+=("$name")
  done
  if [ -n "$BACKUP_FILE" ]; then
    assert_backup_name "$BACKUP_FILE"
    found=0
    for one in "${valid[@]}"; do
      if [ "$one" = "$BACKUP_FILE" ]; then
        found=1
        break
      fi
    done
    if [ "$found" != "1" ]; then
      echo "backup ${BACKUP_FILE} is not in ${BACKUP_DIR}" >&2
      exit 1
    fi
    backup="$BACKUP_FILE"
  else
    if [ "${#valid[@]}" -eq 0 ]; then
      echo "no clinic dump in ${BACKUP_DIR}" >&2
      exit 1
    fi
    backup="${valid[${#valid[@]}-1]}"
  fi
  dump_file="${BACKUP_DIR}/${backup}"
  if [ -L "$dump_file" ] || [ ! -f "$dump_file" ] || [ ! -s "$dump_file" ]; then
    echo "backup ${backup} is not a non-empty file" >&2
    exit 1
  fi
}

read_image_sidecar() {
  local meta="$1" line key value
  local seen_tag=0 seen_digest=0 seen_ref=0 seen_service=0
  sidecar_tag=""
  sidecar_digest="none"
  if [ -L "$meta" ] || [ ! -f "$meta" ]; then
    echo "image record is missing beside the dump" >&2
    return 1
  fi
  while IFS= read -r line || [ -n "$line" ]; do
    [ -n "$line" ] || continue
    case "$line" in
      *=*) ;;
      *)
        echo "refusing image sidecar" >&2
        return 1
        ;;
    esac
    key="${line%%=*}"
    value="${line#*=}"
    case "$key" in
      service)
        [ "$seen_service" = "1" ] && { echo "refusing image sidecar" >&2; return 1; }
        seen_service=1
        [ "$value" = "$service" ] || { echo "refusing image sidecar" >&2; return 1; }
        ;;
      image_tag)
        [ "$seen_tag" = "1" ] && { echo "refusing image sidecar" >&2; return 1; }
        seen_tag=1
        sidecar_tag="$value"
        ;;
      image_digest)
        [ "$seen_digest" = "1" ] && { echo "refusing image sidecar" >&2; return 1; }
        seen_digest=1
        sidecar_digest="$value"
        ;;
      image_ref)
        [ "$seen_ref" = "1" ] && { echo "refusing image sidecar" >&2; return 1; }
        seen_ref=1
        ;;
      *)
        echo "refusing image sidecar" >&2
        return 1
        ;;
    esac
  done <"$meta"
  if [ -z "$sidecar_tag" ] || [ "$sidecar_tag" = "none" ]; then
    echo "backup has no image tag" >&2
    return 1
  fi
  assert_tag "$sidecar_tag"
  if [ -z "$sidecar_digest" ] || [ "$sidecar_digest" = "none" ]; then
    sidecar_digest="none"
  elif [[ ! "$sidecar_digest" =~ ^sha256:[0-9a-f]{64}$ ]]; then
    echo "refusing image digest" >&2
    return 1
  fi
}

take_safety_dump() {
  local db="$1" stamp out
  stamp="$(date -u +%Y%m%dT%H%M%SZ)"
  mkdir -p "$BACKUP_DIR"
  chmod 700 "$BACKUP_DIR"
  out="${BACKUP_DIR}/clinic-pre-restore-${stamp}.dump"
  if [ -e "$out" ]; then
    out="${BACKUP_DIR}/clinic-pre-restore-${stamp}-$$.dump"
  fi
  docker exec -e PGDATABASE="$db" era-postgres \
    sh -c 'pg_dump -U "$POSTGRES_USER" -d "$PGDATABASE" -Fc --no-owner --no-acl' >"$out"
  chmod 600 "$out"
  if [ ! -s "$out" ]; then
    rm -f "$out"
    echo "pg_dump wrote an empty file" >&2
    return 1
  fi
  if ! docker exec -i era-postgres pg_restore -l >/dev/null <"$out"; then
    rm -f "$out"
    echo "pg_dump output is not a pg_restore archive" >&2
    return 1
  fi
  if ! write_image_sidecar "$out" "$running_tag" "$running_digest" "$running_ref"; then
    rm -f "$out" "${out%.dump}.image"
    echo "safety dump image record failed" >&2
    return 1
  fi
  safety_dump="$out"
  echo "safety pg_dump ${db} -> ${out}"
}

terminate_clinic_sessions() {
  local db="$1"
  docker exec -e PGDATABASE="$db" era-postgres \
    sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$PGDATABASE" -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = current_database() AND pid <> pg_backend_pid();"' \
    >/dev/null
}

restore_dump() {
  local db="$1" file="$2"
  docker exec -i -e PGDATABASE="$db" era-postgres \
    sh -c 'pg_restore -U "$POSTGRES_USER" -d "$PGDATABASE" --clean --if-exists --no-owner --no-acl --exit-on-error --single-transaction' \
    <"$file"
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

start_stopped_container() {
  docker start "$container" >/dev/null || echo "could not start ${container}" >&2
}

pull_recorded_image() {
  local tag="$1" digest="$2" base
  base="${ghcr_prefix%/}/${service}"
  if [ -z "${GHCR_PULL_TOKEN:-}" ] || [ -z "${GH_ACTOR:-}" ]; then
    echo "GHCR_PULL_TOKEN or GH_ACTOR is empty" >&2
    return 1
  fi
  printf '%s' "$GHCR_PULL_TOKEN" | docker login ghcr.io -u "$GH_ACTOR" --password-stdin >/dev/null
  # Pull while clinic is still running. A digest pull does not move the tag;
  # the tag is applied only after the database restore commits.
  if [ "$digest" != "none" ]; then
    docker pull "${base}@${digest}"
    docker image inspect "${base}@${digest}" >/dev/null
  else
    compose_with_tag "$tag" pull "$service"
    docker image inspect "${base}:${tag}" >/dev/null
  fi
}

dry_run_plan() {
  if [ -n "$BACKUP_FILE" ]; then
    assert_backup_name "$BACKUP_FILE"
    backup="$BACKUP_FILE"
  else
    backup="latest-clinic-dump"
  fi
  if [ "$ROLLBACK_IMAGE" = "true" ]; then
    image_tag="sidecar-on-droplet"
    image_digest="sidecar-on-droplet"
  else
    image_tag="recorded-on-droplet"
    image_digest="recorded-on-droplet"
  fi
  echo "plan: no SSH and no docker"
  echo "plan: do not write .env or ENV_FILE"
  echo "plan: list clinic dumps in ${BACKUP_DIR} (name, size, date)"
  echo "plan: backup ${backup}"
  echo "plan: pg_dump the current clinic database to clinic-pre-restore-<timestamp>.dump and abort if that dump fails"
  echo "plan: docker stop ${container} only, then pg_restore into ${database} only"
  echo "plan: data written to the clinic database after the chosen dump is lost"
  if [ "$ROLLBACK_IMAGE" = "true" ]; then
    echo "plan: pull the image tag and digest stored beside the dump, then recreate ${container}"
  else
    echo "plan: recreate ${container} from the image tag already running, without pull"
  fi
  echo "plan: GET http://127.0.0.1:${port}${health_path} for ${HEALTH_TIMEOUT_SEC}s and require restart count 0"
}

restore() {
  local db start_tag poll_ok
  umask 077
  cd "$ROOT"
  if [ ! -f .env ] || [ ! -f docker-compose.yml ] || [ ! -f docker-compose.prod.yml ]; then
    echo "droplet checkout at ${ROOT} is missing .env or compose files; this workflow does not create them" >&2
    exit 1
  fi
  db="$(database_name)"
  case "$db" in
    ""|*[!A-Za-z0-9_-]*)
      echo "refusing database name from ${database_env}" >&2
      exit 1
      ;;
  esac
  ghcr_prefix="$(read_dotenv_key GHCR_IMAGE_PREFIX)"
  assert_ghcr_prefix "$ghcr_prefix"
  list_and_choose
  echo "selected backup ${backup}"
  if [ "$ROLLBACK_IMAGE" = "true" ]; then
    if ! read_image_sidecar "${dump_file%.dump}.image"; then
      echo "image rollback refused before the clinic container was stopped" >&2
      exit 1
    fi
    image_tag="$sidecar_tag"
    image_digest="$sidecar_digest"
  fi
  if ! capture_running_image; then
    exit 1
  fi
  if [ "$ROLLBACK_IMAGE" != "true" ]; then
    if [ "$running_tag" = "none" ]; then
      echo "running clinic image has no tag; cannot start it again without changing the image" >&2
      exit 1
    fi
    image_tag="$running_tag"
    image_digest="$running_digest"
    if ! docker image inspect "${ghcr_prefix%/}/${service}:${running_tag}" >/dev/null; then
      echo "running clinic image is not present locally; database was not restored" >&2
      exit 1
    fi
  elif ! pull_recorded_image "$sidecar_tag" "$sidecar_digest"; then
    echo "could not pull the recorded clinic image; database was not restored" >&2
    exit 1
  fi
  if ! take_safety_dump "$db"; then
    echo "safety dump failed; clinic database was not restored" >&2
    exit 1
  fi
  if ! docker stop -t 30 "$container" >/dev/null; then
    echo "could not stop ${container}; database was not restored; safety dump ${safety_dump}" >&2
    exit 1
  fi
  if ! terminate_clinic_sessions "$db"; then
    echo "could not disconnect clinic database sessions; database was not restored; safety dump ${safety_dump}" >&2
    start_stopped_container
    exit 1
  fi
  if ! restore_dump "$db" "$dump_file"; then
    echo "pg_restore failed; clinic database left unchanged; safety dump ${safety_dump}" >&2
    start_stopped_container
    exit 1
  fi
  echo "pg_restore ${backup} into ${db}"
  if [ "$ROLLBACK_IMAGE" = "true" ]; then
    start_tag="$sidecar_tag"
    if [ "$sidecar_digest" != "none" ]; then
      if ! docker tag "${ghcr_prefix%/}/${service}@${sidecar_digest}" "${ghcr_prefix%/}/${service}:${sidecar_tag}"; then
        echo "could not pin the recorded image; ${container} is stopped; safety dump ${safety_dump}" >&2
        exit 1
      fi
    fi
  else
    start_tag="$running_tag"
  fi
  if ! compose_with_tag "$start_tag" up -d --no-deps --pull never --force-recreate "$service"; then
    echo "compose up failed for ${service}; safety dump ${safety_dump}" >&2
    start_stopped_container
    exit 1
  fi
  poll_ok=0
  poll_health || poll_ok=1
  read_restart_count || poll_ok=1
  if [ "$poll_ok" != "0" ]; then
    echo "health check failed for ${service}; safety dump ${safety_dump}" >&2
    exit 1
  fi
}

main() {
  resolve_catalog
  assert_timeout
  case "$ROLLBACK_IMAGE" in
    true|false) ;;
    *)
      echo "rollback_image must be true or false" >&2
      exit 2
      ;;
  esac
  assert_outside_rotation_window
  if [ "$DRY_RUN" = "true" ]; then
    dry_run_plan
    exit 0
  fi
  restore
}

trap on_exit EXIT
main
