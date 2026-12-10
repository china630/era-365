# PII and audit key rotation

Rotate `PII_ENCRYPTION_KEY`, `PII_BLIND_INDEX_KEY`, and `AUDIT_HASH_SECRET` without deleting ciphertext or rewriting audit history.

`AuditChainResealService` / `audit:reseal` rewrites every hash. Do not use it to rotate `AUDIT_HASH_SECRET`.

## Env names

The three current materials (`PII_ENCRYPTION_KEY`, `PII_BLIND_INDEX_KEY`, `AUDIT_HASH_SECRET`) are rows in `era_managed_secrets`. Production reads them only from that snapshot (`getSecret`). They are not compose env and the settings screen cannot rotate them (`rotation_via_keyring`).

Key ids and previous lists stay process env. They are not new catalog names. The store's 15-minute `previous` column is the shared-token overlap, not a durable keyring. Historical ciphertext needs the previous list until re-encrypt finishes.

Set the id and previous names on every process that encrypts PII or verifies audit hashes (orchestrator, finance, bank-core, clinic). Names only — generate values on the server, do not commit them. `scripts/pii-reencrypt.ts` and `scripts/audit-epoch-open.ts` load the snapshot before they read the current material.

| Name | Role |
| --- | --- |
| `PII_ENCRYPTION_KEY` | Current AES-256-GCM key material |
| `PII_ENCRYPTION_KEY_ID` | Current key id written into new ciphertext (`v2:<id>:...`). Omit only while the process is still on the original key (id `legacy`) |
| `PII_ENCRYPTION_KEY_PREVIOUS` | Comma list. Each item is `id:material`. The original dev/prod literal is `legacy:<previous material>` |
| `PII_BLIND_INDEX_KEY` | Current HMAC key |
| `PII_BLIND_INDEX_KEY_ID` | Label for the current blind key (not stored on the HMAC) |
| `PII_BLIND_INDEX_KEY_PREVIOUS` | Comma list, same `id:material` shape. Keep the original as `legacy:<previous material>` until re-index finishes |
| `AUDIT_HASH_SECRET` | Current audit hash secret (raw string, same as before) |
| `AUDIT_HASH_SECRET_ID` | New id. Required before `audit-epoch-open`. Must not be `legacy` |
| `AUDIT_HASH_SECRET_PREVIOUS` | Comma list. First rotation: `legacy:<previous AUDIT_HASH_SECRET>` |

Database URLs the jobs read (do not log the values):

| Target | URL env |
| --- | --- |
| mdm | `MDM_DATABASE_URL` |
| orchestrator | `ORCHESTRATOR_DATABASE_URL` or `DATABASE_URL` |
| finance | `FINANCE_DATABASE_URL` or `DATABASE_URL` |
| bank-core | `BANK_CORE_DATABASE_URL` or `DATABASE_URL` |
| clinic | `CLINIC_DATABASE_URL` or `DATABASE_URL` |

## Ciphertext

- Legacy rows stay `v1.<iv>.<ciphertext>.<tag>` and decrypt with the key id `legacy`.
- While the active key id is `legacy` (no `PII_ENCRYPTION_KEY_ID`, or the id is the word `legacy`), new writes stay `v1.<iv>.<ciphertext>.<tag>`. The previous orchestrator and finance `decryptText` only splits on dots. A `v2:` row written before any rotation would be unreadable after a code rollback.
- After a rotation sets a non-legacy id, new rows are `v2:<key id>:<iv>:<ciphertext>:<tag>`.
- Decrypt accepts both formats. Encrypt uses the current key. `v2` is not written until that id changes on purpose.
- Blind-index lookups query the current HMAC and every previous HMAC until the re-encrypt job has rewritten the row.

## Order of steps

1. Deploy this code while the **current** key material is still `PII_ENCRYPTION_KEY` / `PII_BLIND_INDEX_KEY` / `AUDIT_HASH_SECRET` and the `*_ID` / `*_PREVIOUS` variables are unset. Confirm login, FIN lookup, and VÖEN lookup still work. New ciphertext stays `v1.<iv>.<ct>.<tag>` and the previous image can still decrypt it. Do not set a new key id in this step.
2. Stop writers (scale orchestrator, finance, bank-core, and clinic to zero) so nothing encrypts between the env change and the jobs.
3. Set the new `PII_ENCRYPTION_KEY` and `PII_ENCRYPTION_KEY_ID`. Put the previous material in `PII_ENCRYPTION_KEY_PREVIOUS` as `legacy:<previous>`. Do the same for `PII_BLIND_INDEX_KEY` / `PII_BLIND_INDEX_KEY_PREVIOUS`.
4. Dry-run, then re-encrypt. From the repo root, with the URLs above set:

```text
npx tsx scripts/pii-reencrypt.ts --target all --dry-run --batch-size 200
npx tsx scripts/pii-reencrypt.ts --target all --batch-size 200
```

Resume after a stop with `--resume` (checkpoint `tmp/pii-reencrypt-checkpoint.json`, gitignored). The job is idempotent: a row already on the current key id and current HMAC is skipped.

Tables: MDM persons (names, FIN, phone, email, phone blind index), person identifiers (FIN and other ids), addresses, kin, identity documents, HR profile, legal entities; orchestrator users, organizations, access secrets, satellite endpoint secrets, fiscal and payment secrets, `system_config` secret strings; finance organizations, users, employees, counterparties, card requests, and `network_documents.issuer_tax_id_blind_index` copies; bank-core `voen_cipher` / `voen_blind_index` filled from plaintext `voen` (plaintext is kept); clinic `lis_print_job.payload_cipher`.

5. Verify a sample of FIN, phone, and VÖEN lookups, and one fiscal/payment secret decrypt, while `*_PREVIOUS` is still set. Counters must show `decryptFailed=0`. A second run should report `reencrypted=0`.
6. Audit epoch, still with writers stopped. Set `AUDIT_HASH_SECRET` to the new secret, `AUDIT_HASH_SECRET_ID` to a new id, and `AUDIT_HASH_SECRET_PREVIOUS` to `legacy:<previous secret>`.

```text
npx tsx scripts/audit-epoch-open.ts --target finance
npx tsx scripts/audit-epoch-open.ts --target orchestrator
```

The command inserts `audit_chain_epochs` (epoch, key id, anchor hash = last hash of that organization chain, started_at). It does not update `audit_logs`. Repeat is refused when that key id is already the open epoch.

7. Start the processes with the new env. New audit rows hash with the current secret. Verify walks each epoch with that epoch's secret. Rows from before the first epoch use the `legacy` secret. Orchestrator rows that never had a hash stay valid only until the first hashed row; a null hash after that is a break. Finance still treats a null hash as a break.
8. After lookups and `verifyOrganizationChain` are clean, remove `PII_ENCRYPTION_KEY_PREVIOUS`, `PII_BLIND_INDEX_KEY_PREVIOUS`, and `AUDIT_HASH_SECRET_PREVIOUS` on a later change window. Do not remove them in the same change as the rotation.

## Rollback

Keep the previous material in the `*_PREVIOUS` lists until step 5 and step 7 pass. Rollback is putting the previous material back into the current variables (id `legacy` or the id that ciphertext / the open epoch names) and leaving the new material in `*_PREVIOUS` so `v2:<new id>` rows still open. Do not delete `audit_chain_epochs` rows. Do not run reseal.

Until a rotation changes the key id, writers emit `v1` dot ciphertext. Rolling the image back before that rotation still decrypts rows written by the new image. After the first non-legacy id, rollback must keep that id in `*_PREVIOUS` or those `v2` rows do not open.

Bank customer `voen` stays plaintext. `voen_cipher` and `voen_blind_index` are extra nullable columns. The previous bank-core client selects `voen` and does not read the new columns, so old lookups are unchanged. Do not drop the columns on code rollback.

MDM phone ciphertext uses the same ring. While the id is `legacy`, `phoneCipher` stays `v1` and the previous `decryptText` opens it. `phoneBlindIndex` is an extra column. Queries that do not filter on it still find the person.

`audit_chain_epochs` is a new table. The previous verifier does not read it. No row is inserted until `audit-epoch-open` during a deliberate rotation. An empty table does not change hash checks. Leave the table in place on code rollback. Do not open an epoch before that rotation.

## What this does not do

Reseal rewrites the chain under one secret and hides which key produced each row. Epochs keep each segment verifiable with its own secret.

## Other process secrets (same deploy)

| Name | Where | Notes |
| --- | --- | --- |
| `FNB_POS_WEBHOOK_SECRET` | fnb-pos | Reservation-lifecycle webhook. Empty in production is rejected. `FB_POS_WEBHOOK_SECRET` still verifies, with a deprecation warning, until it is removed |
| `ERA_GUEST_QR_SECRET` | orchestrator (and any process that mints guest QR tokens) | Read from `era_managed_secrets` via `getSecret`. Production does not borrow `ERA_SSO_SHARED_SECRET`. `ERA_GUEST_IDENTITY_SECRET` is a non-production alias only. A missing row throws `ERA_GUEST_QR_SECRET is required in production` |
| `ERA_GUEST_IDENTITY_ACCEPT_SSO` | same processes | `1` or `until:<ISO instant>`. While open, verify also accepts tokens signed with `ERA_SSO_SHARED_SECRET`. Unset after those tokens expire |
| `DATA_HUB_SERVICE_TOKEN` | data-hub, finance-core, orchestrator, bank-core | Same value on each, stored in `era_managed_secrets`. Orchestrator also gets `ERA_DATA_HUB_URL=http://data-hub:4200` |

`ERA_GUEST_QR_SECRET` is a managed secret. Seed it (container value, else `ERA_GUEST_IDENTITY_SECRET` on the running orchestrator, else a generated value). Do not leave the row missing. Guest QR tokens are short-lived, so a generated value only invalidates tokens already in flight.
