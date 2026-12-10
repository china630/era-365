# Cut over nine secrets into the encrypted store

The nine names are `ORCHESTRATOR_INTERNAL_SERVICE_TOKEN`, `MDM_INTERNAL_SERVICE_TOKEN`, `SATELLITE_BRIDGE_SECRET`, `PII_ENCRYPTION_KEY`, `PII_BLIND_INDEX_KEY`, `AUDIT_HASH_SECRET`, `PAYROLL_EXPORT_SIGN_SECRET`, `BANK_DBO_OTP_PEPPER`, and `FINANCE_INTERNAL_SERVICE_TOKEN`.

`PII_ENCRYPTION_KEY`, `PII_BLIND_INDEX_KEY`, and `AUDIT_HASH_SECRET` are copied as they are. Do not generate new values for them here. Keyring rotation is a different runbook.

## Order

1. Deploy the image that contains the `era_managed_secrets` migration. `migrate deploy` on the orchestrator database creates the table. Do not drop or rewrite it.
2. Add one line to the prod `.env`: `ERA_SECRETS_MASTER_KEY` (64 hex chars from `openssl rand -hex 32`). A Docker secret file is the same key via `ERA_SECRETS_MASTER_KEY_FILE`. Do not put the nine names into `.env`.
3. Restart the stack once so compose no longer requires the nine names and every service has the master key. The old container environment still holds the nine values until this restart is replaced; take the seed from the **running** containers before that restart, or from the still-injected env on the first boot that has both the master key and the old values.
4. On the prod host, from this repo:

   ```bash
   npm run build --prefix packages/satellite-kit
   node scripts/seed-managed-secrets.mjs --dry-run
   node scripts/seed-managed-secrets.mjs
   ```

   The script reads `printenv` inside `era-orchestrator`, `era-finance-core`, `era-hotel-pms`, `era-clinic`, `era-fnb-pos`, `era-bank-core`, and `era-wholesale`. It prints `NAME status` only. A second run prints `unchanged`. `differs` means the database already has another value; the script does not overwrite, including for the three strict keys.
5. Restart the seven services. They read the table, then env. Confirm the settings screen (`/settings/secrets`, platform admin) shows Database for each seeded name and no value.

## Check

- `node scripts/seed-managed-secrets.mjs --dry-run` prints `unchanged` for every name that was seeded.
- A service log does not contain `[managed-secrets] table era_managed_secrets is missing`.
- Shared-token calls still succeed. For one window (15 minutes) after a UI rotate, the previous token is still accepted.

## Rollback

1. Put the nine current values back into the process environment (they are still valid; the seed did not change PII or audit keys).
2. Restart. With the table unreadable or the master key removed, the resolver uses env.
3. Leave the table in place. Deleting rows is not required for rollback and is not part of this runbook.

Do not rotate PII or audit from the settings screen. That action is rejected on purpose.
