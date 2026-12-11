# ADR: Managed secrets in one encrypted table

**Status:** Accepted  
**Date:** 2026-12-10

## Context

Production compose required application secrets with `${VAR:?}`. Phase 1 moved nine names. Phase 2 moves twelve more: `ERA_JWT_SECRET`, `AUTH_JWT_SECRET`, `BANK_DBO_JWT_SECRET`, `CONTROL_PLANE_SERVICE_TOKEN`, `SATELLITE_EVENT_SERVICE_TOKEN`, `DATA_HUB_SERVICE_TOKEN`, `BANK_CORE_SERVICE_TOKEN`, `CLINIC_BRIDGE_SECRET`, `POS_BRIDGE_SECRET`, `FNB_POS_WEBHOOK_SECRET`, `ERA_GUEST_QR_SECRET`, and `HOTEL_SECRET_BOX_KEY`. They are not in the prod `.env`.

The open keyring change (PR #17, `cursor/pii-audit-key-rotation-eb5d`) versions `PII_ENCRYPTION_KEY`, `PII_BLIND_INDEX_KEY`, and `AUDIT_HASH_SECRET` and opens audit epochs. This store must not become a second keyring.

`POSTGRES_PASSWORD`, `ERA_SSO_SHARED_SECRET`, and `ERA_SECRETS_MASTER_KEY` stay in env. SSO readers are listed in the phase 2 PR. They are not rows in this table.

## Decision

1. **One table, orchestrator database.** `era_managed_secrets` lives in `era_orchestrator`. It is platform material, not a tenant table, so it has no `organizationId`. A copy in each service database would need a fan-out transaction the services cannot share.

2. **No chicken-and-egg with the nine secrets.** Every service already has `DATABASE_URL` for the shared Postgres role. The resolver rewrites that URL's database name to `ORCHESTRATOR_DB` (default `era_orchestrator`). Reading ciphertext does not use `ORCHESTRATOR_INTERNAL_SERVICE_TOKEN` or any of the other eight names. Decryption uses only `ERA_SECRETS_MASTER_KEY`.

3. **One new env key.** `ERA_SECRETS_MASTER_KEY` is required on every service that reads a catalog key, together with `ORCHESTRATOR_DB`. The service's own `DATABASE_URL` is rewritten to that database name. That set is the original seven (orchestrator, finance-core, hotel-pms, fnb-pos, clinic, bank-core, wholesale) plus data-hub, retail-pos, logistics, construction, crm, auto-service, bank, and bank-dbo. `ERA_SECRETS_MASTER_KEY_FILE` is accepted when a Docker secret file is mounted; the file contents are the same key. Prod `.env` and the compose service environments do not carry the catalog names. A comment in `docker-compose.yml` marks each service that used to receive them.

4. **Envelope.** AES-256-GCM. The master key is 32 bytes (64 hex or standard base64) or HKDF-SHA256 of a longer string. The secret name is the AAD. The wire format is `v1.<iv>.<ciphertext>.<tag>` (base64url). A previous ciphertext and `previous_valid_until` cover a 15-minute overlap so verifiers accept the old and the new shared token while caches refresh.

5. **Read order.** In-memory snapshot of the last successful decrypt. Dev, test, and CI then fall back to process env and ConfigService, including when the database or the master key is absent. Production (`NODE_ENV=production`) reads the nine names only from that snapshot. A missing row fails closed and the error names the key and no value. Env and ConfigService are ignored in production even when they are set. The snapshot is refreshed at boot and about every 10 seconds. A verifier that misses reloads before it rejects. After a database row is loaded, its plaintext is copied onto `process.env`. That write is not a second source: production does not read catalog names back from env. Names absent from the snapshot are removed from `process.env` in production. PII and audit readers take the current material with `getSecret`. Key ids and `*_PREVIOUS` stay outside this table. The 15-minute previous column is not their history.

6. **Manual rotation** from the orchestrator admin API generates a new value for shared tokens and payroll/pepper. `PII_ENCRYPTION_KEY`, `PII_BLIND_INDEX_KEY`, and `AUDIT_HASH_SECRET` return 403. Their rotation stays on the keyring runbook. `HOTEL_SECRET_BOX_KEY` also returns 403. It encrypts channel-manager payloads at rest. Rotating the key without decrypting and re-encrypting those payloads makes them unreadable. The seed does not overwrite a different stored value. The re-encrypt plan is in the cutover runbook. This change does not rotate that key.

7. **JWT verify cache.** `cachedSecret` reads the in-memory snapshot. It does not open Postgres. The boot refresh and the 10-second timer are the only database reads. Passport and satellite session verify call that cache. Next staff middleware runs on the Node.js runtime so it sees the same snapshot as `onSatelliteBoot`.

## Risks

- The Postgres role in `DATABASE_URL` can read every service database, including this table. The ciphertext is useless without the master key. A stolen master key plus database access decrypts all nine.
- Swapping the database name assumes the same role can `CONNECT` to `era_orchestrator`. An on-prem bank with a different Postgres falls back to env until that URL works.
- Next.js Edge middleware cannot open Postgres. The MDM proxy that used to attach the service token in middleware now runs as a Node route.
- A 15-minute overlap means a retired token still works until `previous_valid_until`. That is the desync window, not a second long-term key.
- Boot before the migration exists logs that the table is missing. Outside production the resolver keeps env. Production without the table or the master key fails closed and does not read env.

## Related

- [Runbook](../runbooks/managed-secrets-cutover.md)
- PR #17 keyring (do not fold key ids into this table)
- [control-plane-jwt-keys](./control-plane-jwt-keys.md)
