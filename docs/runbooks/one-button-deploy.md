# One-button production deploy

Deploy one service to the production droplet without rewriting `.env`.
Clinic is the only enabled service. The GitHub environment `production` is the button: a required reviewer approves the job, then the job SSHs, applies pending Prisma migrations, recreates that service, and rolls the image back if health fails.

Workflow: [`.github/workflows/deploy-one-button.yml`](../../.github/workflows/deploy-one-button.yml).
Remote steps: [`scripts/one-button-deploy.sh`](../../scripts/one-button-deploy.sh).

This does not replace [Deploy production](../../.github/workflows/deploy-production.yml) or [Deploy staging](../../.github/workflows/deploy-staging.yml). Those workflows still copy `ENV_FILE` over the droplet `.env`.

## How to press

1. The clinic image must already be in GHCR, or a push to `master` that touches `era-clinic/**` must be building it. Tags come from [build-images.yml](../../.github/workflows/build-images.yml): `dev-<short-sha>`, `master-<short-sha>`, and `sha-<short-sha>`.
2. Actions → **One-button deploy** → **Run workflow**.
3. Leave `image_tag` empty to use the newest `dev-<sha>` tag GHCR already has for that service. On a push to `master`, the tag is `master-<sha>` of that commit.
4. `service` stays `clinic`.
5. Set `dry_run` to see the plan with no SSH. Leave it off to deploy.
6. Run the workflow. GitHub holds the job until a required reviewer of the `production` environment approves it. That approval is the button.
7. The job summary lists `ONE_BUTTON` lines: tag, previous tag, health, restart count, pending migrations, dump path, rollback `yes` / `no`.

The workflow file is visible as a manual button only after it is on the default branch (`master`). A push to `master` also queues this workflow when `era-clinic/**` changes, and that run waits on the same approval.

## When it refuses

The job fails before SSH when the Asia/Baku clock is inside **02:00 inclusive through 02:45 exclusive**. That is the nightly secret-rotation window. Approve again after 02:45.

It also fails closed when:

- `service` is not `clinic`
- the image tag is missing from GHCR after the wait (about 3 minutes for a manual run, about 25 minutes for a `master` push)
- `SSH_HOST`, `SSH_USER`, or `SSH_PRIVATE_KEY` is missing on the `production` environment
- `/opt/era-ecosystem/.env` or the compose files are missing on the droplet

## What the server already needs

Path: `/opt/era-ecosystem` (compose project `era-ecosystem`).

- Existing `.env` with `GHCR_IMAGE_PREFIX=ghcr.io/<owner>/era-365` (the value [build-images.yml](../../.github/workflows/build-images.yml) pushes). This workflow reads that file and does not write it.
- `docker-compose.yml` and `docker-compose.prod.yml` checked out.
- Running `era-postgres` and, for a rollback target, the current `era-clinic` container.
- Clinic database name `era_clinic`, unless `CLINIC_DB` in `.env` says otherwise.
- SSH from GitHub Actions to port `SSH_PORT` (default 22).
- Disk for `/var/backups/era/one-button/` (mode `0700`, dump files mode `0600`).

No new GitHub secret is required when the `production` environment already has the secrets used by Deploy production:

| Name | Role |
|------|------|
| `SSH_HOST` | Droplet hostname |
| `SSH_USER` | SSH user |
| `SSH_PRIVATE_KEY` | Deploy key |
| `SSH_PORT` | Optional; default `22` |

`ENV_FILE` is not read and not written.

Environment `production` must require a reviewer. The workflow file cannot set that rule. Without a required reviewer, a `master` push would deploy as soon as the image exists.

## What the job does

1. Resolve the tag and wait until GHCR has it.
2. SSH to `/opt/era-ecosystem` and `docker login` to `ghcr.io` with the job token (not printed).
3. Read the running `era-clinic` image tag. That tag is the rollback target.
4. `docker compose pull` the new clinic image. `IMAGE_TAG` is passed only in the process environment and a temp file under `/tmp`. The droplet `.env` stays as it is.
5. Compare `prisma/migrations` inside the new image with `_prisma_migrations` in the clinic database.
6. If any migration is pending: `pg_dump -Fc` of that database, then a sibling `<dump>.image` file with the running clinic image tag and registry digest (the image that matches the dumped schema, before `compose up`). Then `docker compose run --rm --no-deps --entrypoint node clinic scripts/docker-migrate-deploy.mjs`. Migrations are created in the repo (`prisma migrate dev --create-only`) and applied only here. The `.image` file is four lines (`service`, `image_tag`, `image_digest`, `image_ref`) and contains no `.env` values.
7. `docker compose up -d --no-deps clinic`.
8. Poll `http://127.0.0.1:3203/api/health` from inside the container for 180 seconds. Require HTTP 200, container status `running`, and restart count `0`.

## Rollback

Health or `compose up` failure starts the previous image tag again (`pull` + `up -d --no-deps`) and the job still fails. The summary sets `rollback=yes` when that recreate was requested. A 60-second health poll of the restored container is recorded as `restored_health` and does not turn the job green.

If clinic was not running, or its image has no tag, there is no rollback target. The job stops `era-clinic` and sets `rollback=no-target`.

A failed migration does not replace the running container. The dump path is in the log. Image rollback does not restore the database. Restoring a dump drops clinic rows written after that dump. Use **Restore clinic DB from backup** below. The emergency command on the droplet, using the postgres user already inside `era-postgres`, is:

```bash
docker exec -i era-postgres pg_restore -U "$POSTGRES_USER" -d era_clinic --clean --if-exists \
  </var/backups/era/one-button/<dump-file>
```

Replace `era_clinic` when `CLINIC_DB` is set. Do not paste passwords into the command.

## Restore the clinic database

Workflow: [`.github/workflows/restore-clinic-db.yml`](../../.github/workflows/restore-clinic-db.yml), displayed as **Restore clinic DB from backup**.

Same `production` reviewer, same **02:00 inclusive through 02:45 exclusive** Asia/Baku refusal, same `SSH_HOST`, `SSH_USER`, `SSH_PRIVATE_KEY`, and `SSH_PORT`. It does not write `.env` or `ENV_FILE`. It uses the same concurrency group as One-button deploy, so the two jobs cannot overlap.

1. Leave `backup_file` empty to use the newest `clinic-*.dump` in `/var/backups/era/one-button/` (including `clinic-pre-restore-*`). Or type only the file name from the log. The log prints name, size, and UTC date. Paths and `..` are refused.
2. The job writes `clinic-pre-restore-<UTC timestamp>.dump` of the current clinic database, plus a sibling `.image` file, and stops if that dump is empty or is not a `pg_restore` archive. Clinic is still running at that point.
3. It stops only `era-clinic`. `pg_restore --clean --if-exists --single-transaction` loads the chosen dump into the clinic database (`era_clinic`, or `CLINIC_DB` when that name is a single token). Other databases and containers are not stopped and not restored. A failed restore rolls the transaction back and starts the stopped container again.
4. Clinic is recreated with `up -d --no-deps --pull never --force-recreate`. The production entrypoint applies Prisma migrations that are in that image and not in the restored database. `/api/health` must return 200 within 180 seconds, the container must be `running`, and the restart count must be 0. Rows written after the dump stay gone.
5. `rollback_image` also pulls the tag and digest from the sibling `.image` file, then recreates clinic from that image. A dump with no image tag (including dumps taken before sidecars existed) is refused before the container is stopped. Database-only restore still works for those files: leave `rollback_image` off.
6. `dry_run` prints the plan and does not SSH.

Data written to the clinic database after the chosen dump was taken is lost. The safety dump is the database at the moment the button was pressed; pass that file name to return to it.

```bash
DRY_RUN=true SERVICE=clinic ROLLBACK_IMAGE=false \
  ONE_BUTTON_NOW_HHMM=12:00 \
  bash scripts/one-button-restore.sh
```

`ONE_BUTTON_NOW_HHMM` is ignored unless `DRY_RUN=true`.

## Восстановление базы clinic

Кнопка: Actions → **Restore clinic DB from backup**. Окружение `production` ждёт подтверждения, как и деплой. С 02:00 включительно до 02:45 Asia/Baku запуск отклоняется. Секреты те же: `SSH_HOST`, `SSH_USER`, `SSH_PRIVATE_KEY`, `SSH_PORT`. Файл `.env` на сервере не изменяется, `ENV_FILE` не используется, значения секретов в лог не пишутся.

1. `backup_file` оставьте пустым — возьмётся самый новый `clinic-*.dump` в `/var/backups/era/one-button/`. Либо впишите только имя файла. В логе будут имя, размер и дата, без содержимого дампа.
2. `rollback_image` дополнительно возвращает образ clinic к тегу и digest из файла `<дамп>.image` рядом с дампом. Если тега нет, задача останавливается до остановки контейнера. Для старого дампа без `.image` оставьте флаг выключенным: восстановится только база.
3. `dry_run` печатает план и не открывает SSH.
4. Сначала пишется страховочный дамп текущей базы: `clinic-pre-restore-<время UTC>.dump`. Если он не создался, восстановление не начинается, clinic остаётся запущенной.
5. Останавливается только контейнер `era-clinic`. В базу clinic заливается выбранный дамп. Другие базы и сервисы не останавливаются и не перезаписываются. Затем clinic запускается заново с тем же локальным образом (без pull), если образ не откатывали. При старте entrypoint образа применит миграции, которых нет в дампе. Три минуты проверяются HTTP 200 на `/api/health`, статус `running` и нулевой счётчик рестартов.

Данные, записанные в базу clinic после выбранного дампа, при восстановлении пропадают. Страховочный дамп хранит состояние на момент нажатия кнопки; его имя можно указать следующим запуском.

## After a one-button deploy

`.env` `IMAGE_TAG` is unchanged. The running clinic container keeps the new image until some later compose recreate builds clinic from that old tag. Deploy production and a full Deploy staging do that, because they rewrite `.env` and recreate services. Run those only when their `IMAGE_TAG` should also move clinic.

## Enable another service later

Add the compose service to `ENABLED_SERVICES` in `scripts/one-button-deploy-plan.mjs`, the `case` in `scripts/one-button-deploy.sh`, and the workflow `service` choice. Until those three agree, the script exits `2`. Do not add a service whose database or health path is still a guess.

## Local dry run

No SSH, no Docker, no droplet:

```bash
DRY_RUN=true SERVICE=clinic IMAGE_TAG=dev-bbbbbbb \
  ONE_BUTTON_NOW_HHMM=12:00 \
  bash scripts/one-button-deploy.sh
```

`ONE_BUTTON_NOW_HHMM` is ignored unless `DRY_RUN=true`. A real job always uses the Asia/Baku clock.
