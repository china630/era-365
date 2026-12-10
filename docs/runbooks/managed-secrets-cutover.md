# Cut over nine secrets into the encrypted store

The nine names are `ORCHESTRATOR_INTERNAL_SERVICE_TOKEN`, `MDM_INTERNAL_SERVICE_TOKEN`, `SATELLITE_BRIDGE_SECRET`, `PII_ENCRYPTION_KEY`, `PII_BLIND_INDEX_KEY`, `AUDIT_HASH_SECRET`, `PAYROLL_EXPORT_SIGN_SECRET`, `BANK_DBO_OTP_PEPPER`, and `FINANCE_INTERNAL_SERVICE_TOKEN`.

`PII_ENCRYPTION_KEY`, `PII_BLIND_INDEX_KEY`, and `AUDIT_HASH_SECRET` are copied as they are. Do not generate new values for them here. Keyring rotation is a different runbook.

Production (`NODE_ENV=production`) reads these nine names only from `era_managed_secrets`. It does not fall back to env or compose. After this cutover, prod `.env` has one new line, `ERA_SECRETS_MASTER_KEY`, and does not contain the nine names. `docker-compose.yml` does not pass them into service environments.

## Order

1. Deploy the image that contains the `era_managed_secrets` migration. `migrate deploy` on the orchestrator database creates the table. Do not drop or rewrite it.
2. Add one line to the prod `.env`: `ERA_SECRETS_MASTER_KEY` (64 hex chars from `openssl rand -hex 32`). A Docker secret file is the same key via `ERA_SECRETS_MASTER_KEY_FILE`. Do not add the nine names to `.env`.
3. Seed from the containers that are **still running** with the previous compose (those processes still hold the nine values). Do this before the restart that drops the names from the service environment.

   ```bash
   npm run build --prefix packages/satellite-kit
   node scripts/seed-managed-secrets.mjs --dry-run
   node scripts/seed-managed-secrets.mjs
   ```

   The script reads `printenv` inside `era-orchestrator`, `era-finance-core`, `era-hotel-pms`, `era-clinic`, `era-fnb-pos`, `era-bank-core`, and `era-wholesale`. It prints `NAME status` only. A second run prints `unchanged`. `differs` means the database already has another value; the script does not overwrite, including for the three strict keys.
4. Confirm every seeded name is `unchanged` on a second dry-run. Then deploy the compose file from this change and restart the seven services. The new service environments do not include the nine names. Remove any of those nine lines if they were added to prod `.env` by hand. Leave `ERA_SECRETS_MASTER_KEY`.
5. Open `/settings/secrets` as a platform admin. Each seeded name shows Database. The screen does not show values. A missing database row in production fails the call and names the key.

Dev, test, and CI still use env when the table or the master key is absent. That path is not a production fallback.

## Check

- `node scripts/seed-managed-secrets.mjs --dry-run` prints `unchanged` for every name that was seeded.
- A service log does not contain `[managed-secrets] table era_managed_secrets is missing`.
- `docker compose config` does not list the nine names under a service `environment`.
- Shared-token calls still succeed. For one window (15 minutes) after a UI rotate, the previous token is still accepted.

## Rollback

This image will not accept the nine names from env while `NODE_ENV=production`. Putting them back into prod `.env` or compose does not restore service.

1. If the new image is healthy and the table has the seeded rows, restart. Do not copy the nine names back into prod `.env`.
2. Rolling back to an older image that still reads env requires that older compose and the nine values from the operator vault. This runbook does not print them. The seed reads the running containers once; it does not write a second copy.
3. Leave the table in place. Deleting rows is not part of this runbook.

Do not rotate PII or audit from the settings screen. That action is rejected on purpose.
