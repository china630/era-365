# ADR: PII keyring and audit chain epochs

## Status

Accepted — 2026-12-07

## Context

Production still used the shared dev literals for `PII_ENCRYPTION_KEY`, `PII_BLIND_INDEX_KEY`, and `AUDIT_HASH_SECRET`. Ciphertext was `v1.<iv>.<ct>.<tag>` with no key id. Blind indexes were a single HMAC, so a new blind key hid every lookup. `AuditChainResealService` rewrites the whole finance chain and is the wrong tool for a planned rotation.

## Decision

1. While the active key id is `legacy`, encrypt writes the historical `v1.<iv>.<ct>.<tag>` so the previous image can still decrypt. After a deliberate rotation (id other than `legacy`), encrypt writes `v2:<key id>:<iv>:<ct>:<tag>`. Readers accept both. `v1` rows decrypt with key id `legacy`.
2. The process holds a ring: current material (`PII_ENCRYPTION_KEY`, `PII_BLIND_INDEX_KEY`, `AUDIT_HASH_SECRET`) plus comma-separated `id:material` previous values. Encrypt and new HMACs use the current key. Decrypt and lookups accept every key in the ring.
3. `scripts/pii-reencrypt.ts` rewrites ciphertext and blind indexes in batches. It is idempotent, supports `--dry-run`, `--batch-size`, and `--resume`.
4. `audit_chain_epochs` records epoch, key id, anchor hash (last hash of that chain), and `started_at`. New rows use the current secret. Verify selects the secret by epoch. Opening an epoch does not update `audit_logs`.

## Consequences

- Deploy the readers before rotating material. Keep previous keys until verify passes.
- Reseal remains for already-broken chains. It is not the rotation procedure. See `docs/runbooks/pii-and-audit-key-rotation.md`.
- Bank customer VÖEN stays plaintext; the job also fills `voen_cipher` and `voen_blind_index`.
