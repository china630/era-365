# Cut over managed secrets into the encrypted store

Catalog names (21): `ORCHESTRATOR_INTERNAL_SERVICE_TOKEN`, `MDM_INTERNAL_SERVICE_TOKEN`, `SATELLITE_BRIDGE_SECRET`, `PII_ENCRYPTION_KEY`, `PII_BLIND_INDEX_KEY`, `AUDIT_HASH_SECRET`, `PAYROLL_EXPORT_SIGN_SECRET`, `BANK_DBO_OTP_PEPPER`, `FINANCE_INTERNAL_SERVICE_TOKEN`, `ERA_JWT_SECRET`, `AUTH_JWT_SECRET`, `BANK_DBO_JWT_SECRET`, `CONTROL_PLANE_SERVICE_TOKEN`, `SATELLITE_EVENT_SERVICE_TOKEN`, `DATA_HUB_SERVICE_TOKEN`, `BANK_CORE_SERVICE_TOKEN`, `CLINIC_BRIDGE_SECRET`, `POS_BRIDGE_SECRET`, `FNB_POS_WEBHOOK_SECRET`, `ERA_GUEST_QR_SECRET`, and `HOTEL_SECRET_BOX_KEY`.

`POSTGRES_PASSWORD`, `ERA_SSO_SHARED_SECRET`, and `ERA_SECRETS_MASTER_KEY` stay in env. Prod `.env` keeps only those three secret lines (plus the non-secret settings the stack already had). It does not contain the 21 names.

`PII_ENCRYPTION_KEY`, `PII_BLIND_INDEX_KEY`, and `AUDIT_HASH_SECRET` are copied as they are. The seed never generates a replacement. Keyring rotation is a different runbook. While the active PII key id is `legacy`, new ciphertext stays `v1` dot format so an image rollback can still decrypt it. See [pii-and-audit-key-rotation.md](./pii-and-audit-key-rotation.md).

Production (`NODE_ENV=production`) reads the 21 names only from `era_managed_secrets`. It does not fall back to env. Every service that reads one of them must have `ERA_SECRETS_MASTER_KEY`, `ORCHESTRATOR_DB`, and its `DATABASE_URL` (the store rewrites the database name). That is orchestrator, data-hub, finance-core, hotel-pms, fnb-pos, clinic, retail-pos, logistics, construction, crm, auto-service, wholesale, bank-core, bank, and bank-dbo.

## Order

Do these steps in this order. Do not deploy the new images before the seed has run against the containers that are still up.

### 0. Backup and prove restore

Take a full `pg_dumpall` of the droplet Postgres and a DigitalOcean snapshot of the droplet. Restore the dump onto a throwaway database and confirm `\dt` lists the application tables. Do not start the cutover if that restore check fails. This runbook does not print connection strings.

### 1. Master key in both places that become the droplet `.env`

Generate `ERA_SECRETS_MASTER_KEY` (64 hex chars from `openssl rand -hex 32`, or the same key via `ERA_SECRETS_MASTER_KEY_FILE`). Put that line in the prod `.env` on the droplet.

Also put the same line in the GitHub environment secret `ENV_FILE` used by `.github/workflows/deploy-production.yml`. That workflow writes `ENV_FILE` to `era.droplet.env` and the deploy step runs `mv -f era.droplet.env .env`. The next production deploy **replaces** the droplet `.env`. A key that exists only on the droplet is deleted on that deploy. Staging uses the same `ENV_FILE` pattern in `deploy-staging.yml`.

Do not add the 21 catalog names to `.env` or to `ENV_FILE`.

### 2. Seed from the old containers

The containers still running the previous compose hold the catalog values. The new images do not. Seed now, before the restart that drops those values.

`scripts/seed-managed-secrets.mjs` runs `CREATE TABLE IF NOT EXISTS era_managed_secrets`. The orchestrator migration also creates the table at image entrypoint. Either path is enough. Do not drop or rewrite the table.

```bash
npm run build --prefix packages/satellite-kit
node scripts/seed-managed-secrets.mjs --dry-run
node scripts/seed-managed-secrets.mjs
```

Dry-run prints `NAME source status` and never prints a value. `source` is `container`, `derived`, or `generated`.

| Name | Source when the container env is empty |
| --- | --- |
| `HOTEL_SECRET_BOX_KEY` | `derived` from `AUTH_JWT_SECRET` inside `era-hotel-pms`. That is the value the previous hotel secret-box uses when the dedicated key is unset, so existing payloads stay decryptable. The seed does not use the dev literal. |
| `ERA_GUEST_QR_SECRET` | `derived` from `ERA_GUEST_IDENTITY_SECRET` on `era-orchestrator` when that is set. The previous production signer (`resolveGuestQrSecret`) used `ERA_GUEST_QR_SECRET`, then that identity alias, and did not sign with `ERA_SSO_SHARED_SECRET`. Otherwise `generated`. Guest QR tokens are short-lived. A generated value invalidates tokens already in flight and nothing stored. |
| `PAYROLL_EXPORT_SIGN_SECRET` | `generated`. Payroll export signatures are short-lived links. Production refuses to sign when the value is unset, so there is no durable signature to keep. |
| `FINANCE_INTERNAL_SERVICE_TOKEN` | `generated` when wholesale, finance-core, and orchestrator are all empty. After cutover both sides read this row. No stored payload depends on the previous token. |
| `BANK_DBO_OTP_PEPPER` | `generated` when `era-bank-core` has no value. The pepper is only the HMAC key for a 6-digit OTP (`dbo_otp_challenges.code_hash`, TTL 5 minutes). `otpPepper()` returns 503 before insert when the pepper is missing or shorter than 16 characters, so an empty pepper never writes a row. Login and password hashes do not use it. A pending row, if one exists from an earlier pepper, stops matching at `expiresAt` and is not reused. |
| `PII_ENCRYPTION_KEY`, `PII_BLIND_INDEX_KEY`, `AUDIT_HASH_SECRET` | `container` only. Empty fails the script. Never generated. |
| The other 13 names | `container` only. Empty or a mismatch across containers fails the script. |

A second run prints `unchanged` for rows already stored. `generated` does not roll a new value over an existing row. `differs` means the database already has another value. The script does not overwrite. It does not exit 1 because a payroll, finance-internal, guest-QR, or OTP-pepper value was generated, or because the hotel box was derived.

### 3. Deploy new images and compose

Deploy the images and the merged compose (`docker-compose.yml` + `docker-compose.prod.yml`). Migrations run at container entrypoint. The new environments include `ERA_SECRETS_MASTER_KEY` and `ORCHESTRATOR_DB` on all 15 services above and do not pass the 21 catalog names.

### 4. Verify

- Open `/settings/secrets` as a platform admin. Each of the 21 names shows Database. The screen does not show values. A missing row in production fails the call and names the key.
- Health of all 15 services: orchestrator, data-hub, finance-core, hotel-pms, fnb-pos, clinic, retail-pos, logistics, construction, crm, auto-service, wholesale, bank-core, bank, bank-dbo. A service log must not contain `[managed-secrets] table era_managed_secrets is missing`.
- `docker compose -f docker-compose.yml -f docker-compose.prod.yml config` does not list the 21 names under a service `environment`. It does list `ERA_SECRETS_MASTER_KEY` on each of the 15.
- `node scripts/check-managed-secret-reads.mjs` passes. It checks that each of the 15 services calls `bootManagedSecrets` before `onSatelliteBoot` and before `NestFactory.create`, and that `getSecret` / `cachedSecret` are not called outside a function.

### Boot

`onSatelliteBoot` loads the store with `createRequire` from the kit file. A generated function cannot see the module `require`, so that path used to throw, the empty catch swallowed it, and the snapshot stayed empty. Production then failed on `CONTROL_PLANE_SERVICE_TOKEN is required in production`. Orchestrator, data-hub, and finance-core also call `bootManagedSecrets` directly, which is why those processes stayed up. Finance still logged the swallowed boot error from `bootFinanceRuntimeConfig` → `onSatelliteBoot`.

Each service now awaits `bootManagedSecrets` before it reads a catalog key. The 10 second refresh starts on the first attempt. Production retries for 75 seconds. The log line has the pg error code, the database name, and the attempt. It does not print a secret value or a connection string. If the snapshot is still empty at the deadline, the process exits. Production still does not fall back to env. This fix does not add a compose variable or a droplet env key.

Next route modules and Nest `nest/main.ts` imports are evaluated before `await bootManagedSecrets()` returns. A `getSecret` or `cachedSecret` call in that module body throws `… is required in production` and the process exits before the snapshot exists. Read those names inside the function that uses them. Every Nest entrypoint awaits `bootManagedSecrets` before `NestFactory.create`, including the Nest process that serves `/api` while Next only serves pages. The two processes do not share the snapshot. `scripts/check-managed-secret-reads.mjs` fails if a call sits outside a function. The satellite image copies a root `lib/` directory into the Nest runtime so bank-dbo can resolve `@/lib/prisma`.

### Rollout 2026-12-11

Production finished the cutover at 04:15–04:34 Asia/Baku. All 15 services were healthy: orchestrator, data-hub, finance-core, hotel-pms, fnb-pos, clinic, retail-pos, logistics, construction, crm, auto-service, wholesale, bank-core, bank, and bank-dbo. Fourteen images were `4cbce7b`. bank-dbo was `989498f`.

Dev, test, and CI still use env when the table or the master key is absent. That path is not a production fallback.

Shared-token calls still succeed. For one window (15 minutes) after a UI rotate, the previous token is still accepted.

## Rollback

Old images read the catalog from the environment. This image will not, while `NODE_ENV=production`.

1. Roll back to the previous images **and** the previous compose file.
2. Put the 21 values back from the operator store (the place they were copied from before this cutover). This runbook does not print them. The seed does not write a second copy.
3. Leave `era_managed_secrets` in place. Deleting rows is not part of this rollback.
4. PII and phone ciphertext written while the key id is still `legacy` is `v1` dot format. Image rollback before a key rotation is lossless for those rows. After `PII_ENCRYPTION_KEY_ID` (or the blind or audit id) is changed on purpose, rollback must keep the new material on `*_PREVIOUS` or `v2` rows do not open. Do not rotate as part of this cutover.
5. Bank `voen` stays plaintext. `voen_cipher` / `voen_blind_index` are extra columns the previous client does not read.
6. `audit_chain_epochs` stays empty until a deliberate audit rotation. The previous verifier ignores the table. Do not drop it on rollback.
7. Clinic migration `20261207180000_lis_code_map_dictionary` updates `analyte_dictionary` norms for `TRIG` (ref max 1.7 mmol/L) and `CHOL` (upper bound text). Those are data updates. Rolling the clinic image back does **not** restore the previous norm text. Restore them from the backup in step 0 if the old norms are required.

Do not rotate PII, audit, or `HOTEL_SECRET_BOX_KEY` from the settings screen. Those actions are rejected on purpose.

## Hotel secret box, later

`HOTEL_SECRET_BOX_KEY` encrypts hotel channel-manager payloads (`v1.iv.ct.tag` in `secret-box`). Do not press rotate. A new key without a re-encrypt pass cannot open the old payloads. When an operator chooses to rotate later:

1. Read the current key from the table (do not print it).
2. Decrypt every stored secret-box payload with that key.
3. Generate the next key out of band.
4. Encrypt those payloads with the next key and write them back in one maintenance window.
5. Insert the next key into `era_managed_secrets` only after the rewrite commits.
6. Restart hotel-pms. The settings screen stays locked for this name (`rotation_requires_reencrypt`).

JWT verify uses the in-memory snapshot. It does not query Postgres per request. Staff middleware runs on the Node.js runtime so it shares that snapshot with boot.

Hotel `POST /api/admin/travel-agencies/:id/portal-invite` reads `SATELLITE_EVENT_SERVICE_TOKEN` through `getSecret`. A missing value stays HTTP 503. A request without a staff session stays HTTP 401. The invite does not open Postgres.
