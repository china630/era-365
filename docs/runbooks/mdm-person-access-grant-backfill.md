# MDM PersonAccessGrant backfill (pre-deploy PR #254)

## Why

Orchestrator MDM creates `PersonAccessGrant` only when `organizationId` is present on `POST /internal/v1/mdm/persons/resolve`. Historical hotel/clinic links often called resolve **without** org (relying on a DEDICATED process bind or import paths that skipped org). Those persons exist in MDM with `globalPersonId` on the satellite row, but **ops-profile returns `accessDenied: true`** for the owning org.

After kit PR #254, MDM clients pass org from **request ALS**; without grants, demographics stay hidden even when the link is correct.

Kit belt (same PR): `linkPersonIdentity` / `resolvePersonIdentity` also call `ensurePersonAccessGrant` when org resolves — **does not replace** backfill for already-linked rows.

## Deploy order

1. Deploy orchestrator (unchanged contract).
2. **Run backfill dry-run on each SHARED satellite DB** (hotel + clinic below).
3. **Run with `--apply`** where `missing_grant > 0`.
4. Deploy satellite with kit PR #254.

## Commands

### Hotel (`era-hotel-pms`)

```bash
cd era-hotel-pms
npx tsx scripts/ops/backfill-mdm-person-access-grants.ts
npx tsx scripts/ops/backfill-mdm-person-access-grants.ts --apply
```

Requires: `DATABASE_URL`, MDM S2S token env (`MDM_INTERNAL_SERVICE_TOKEN` or managed secret), orchestrator URL for MDM ops-profile checks.

### Clinic (`era-clinic`)

```bash
cd era-clinic
npx tsx scripts/ops/backfill-mdm-person-access-grants.ts
npx tsx scripts/ops/backfill-mdm-person-access-grants.ts --apply
```

Grants are upserted for the **canonical** person id on the orchestrator side (merged persons included).

## Idempotency

- Dry-run: read-only ops-profile audit (`accessDenied`).
- Apply: `POST …/access-grant` upsert per missing row; safe to re-run.