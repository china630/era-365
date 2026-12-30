# MDM PersonAccessGrant backfill (pre-deploy kit PR #254)

## Why

Legacy hotel/clinic rows have `globalPersonId` but no `PersonAccessGrant` for the owning org → ops-profile `accessDenied`. Kit PR #254 passes org from request ALS; **grants must exist before the new kit build serves traffic**.

## Deploy order (mandatory)

1. Build bundle on ops workstation: `node scripts/ops/build-mdm-grant-backfill-bundles.mjs` (outputs under `era-hotel-pms/scripts/ops/dist/` and `era-clinic/scripts/ops/dist/`).
2. **On the CURRENT running container** (old image, before kit deploy):
   - `docker cp era-hotel-pms/scripts/ops/dist/mdm-person-access-grant-backfill.cjs <container>:/app/mdm-person-access-grant-backfill.cjs`
   - Same for clinic with the clinic artifact.
3. Dry-run: `docker exec -w /app <container> node mdm-person-access-grant-backfill.cjs`  
   Production env already provides `DATABASE_URL`, `CONTROL_PLANE_URL`, `ORCHESTRATOR_EVENT_URL`; **MDM_INTERNAL_SERVICE_TOKEN** loads from managed secrets (orchestrator DB via the same loader as `bootManagedSecrets` in `@era/satellite-kit`).
4. Apply: `docker exec -w /app <container> node mdm-person-access-grant-backfill.cjs --apply`
5. Verify dry-run shows `total_missing_grant=0`.
6. Remove bundle: `docker exec <container> rm /app/mdm-person-access-grant-backfill.cjs`
7. Deploy the new kit image.

No plaintext env files. No pool-registry dependency — org list is **DISTINCT `organizationId`** from local MDM-linked rows only; script exits if zero orgs.

## Dry-run audit

GET ops-profile records **`OPS_PROFILE_READ`** on orchestrator per row checked.

## Dev (tsx)

```bash
cd era-hotel-pms && npx tsx scripts/ops/backfill-mdm-person-access-grants.ts [--apply]
cd era-clinic && npx tsx scripts/ops/backfill-mdm-person-access-grants.ts [--apply]
```