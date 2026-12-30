// scripts/ops/mdm-grant-backfill.clinic.bundle.ts
var import_client = require("@prisma/client");

// scripts/ops/mdm-grant-backfill-lib.ts
function orchBaseUrl() {
  const raw = process.env.ORCHESTRATOR_URL?.trim() || process.env.ERA_ORCHESTRATOR_URL?.trim() || process.env.CONTROL_PLANE_URL?.trim() || "";
  if (!raw) throw new Error("ORCHESTRATOR_URL (or ERA_ORCHESTRATOR_URL) is required");
  return raw.replace(/\/$/, "");
}
function requireMdmServiceToken() {
  const t = process.env.MDM_INTERNAL_SERVICE_TOKEN?.trim();
  if (!t) {
    throw new Error("MDM_INTERNAL_SERVICE_TOKEN is required");
  }
  return t;
}
function requireSatelliteEventToken() {
  const t = process.env.SATELLITE_EVENT_SERVICE_TOKEN?.trim();
  if (!t) {
    throw new Error("SATELLITE_EVENT_SERVICE_TOKEN is required for pool registry");
  }
  return t;
}
function mdmHeaders(token) {
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${token}`,
    "x-service-token": token
  };
}
async function fetchPoolRegistryOrganizationIds(input) {
  const orch = orchBaseUrl();
  const token = requireSatelliteEventToken();
  const baseUrl = input.publicBaseUrl.replace(/\/$/, "");
  if (!baseUrl) {
    throw new Error("ERA_PUBLIC_BASE_URL (satellite public base URL) is required for pool registry");
  }
  const url = new URL(`${orch}/v1/internal/satellite-pool/members`);
  url.searchParams.set("satelliteKey", input.satelliteKey.trim());
  url.searchParams.set("baseUrl", baseUrl);
  const res = await fetch(url.toString(), {
    method: "GET",
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
    signal: AbortSignal.timeout(15e3)
  });
  if (!res.ok) {
    throw new Error(`Pool registry HTTP ${res.status}`);
  }
  const body = await res.json();
  const ids = Array.isArray(body.organizationIds) ? body.organizationIds : [];
  return [
    ...new Set(
      ids.map((s) => typeof s === "string" ? s.trim() : "").filter(Boolean)
    )
  ];
}
function mergeOrganizationIdLists(...lists) {
  return [...new Set(lists.flat().map((s) => s.trim()).filter(Boolean))];
}
function dedicatedProcessOrganizationId() {
  const id = process.env.ERA_SATELLITE_ORGANIZATION_ID?.trim() || process.env.ERA_BANK_ORGANIZATION_ID?.trim() || process.env.ORGANIZATION_ID?.trim() || "";
  return id || void 0;
}
async function resolveBackfillOrganizationIds(input) {
  const topology = (input.topology || process.env.ERA_SATELLITE_DEPLOYMENT_TOPOLOGY || process.env.ERA_DEPLOYMENT_TOPOLOGY || "SHARED").trim();
  const local = await input.discoverLocalOrganizationIds();
  if (topology !== "SHARED") {
    const dedicated = dedicatedProcessOrganizationId();
    return mergeOrganizationIdLists(dedicated ? [dedicated] : [], local);
  }
  let registry = [];
  try {
    registry = await fetchPoolRegistryOrganizationIds({
      satelliteKey: input.satelliteKey,
      publicBaseUrl: input.publicBaseUrl
    });
  } catch (err) {
    console.warn(
      "[mdm-grant-backfill] pool registry unavailable:",
      err instanceof Error ? err.message : String(err)
    );
  }
  const merged = mergeOrganizationIdLists(registry, local);
  if (!merged.length) {
    throw new Error("No organization ids from pool registry or local MDM-linked rows");
  }
  return merged;
}
function normalizeRow(row) {
  const organizationId = row.organizationId?.trim();
  const globalPersonId = row.globalPersonId?.trim();
  if (!organizationId || !globalPersonId) return null;
  return { ...row, organizationId, globalPersonId };
}
async function planMdmPersonAccessGrantBackfill(rows, opts) {
  const token = opts?.serviceToken?.trim() || requireMdmServiceToken();
  const base = (opts?.orchestratorUrl?.trim() || orchBaseUrl()).replace(/\/$/, "");
  const missing = [];
  let alreadyGranted = 0;
  let skippedInvalid = 0;
  const errors = [];
  for (const raw of rows) {
    const row = normalizeRow(raw);
    if (!row) {
      skippedInvalid += 1;
      continue;
    }
    try {
      const q = `?organizationId=${encodeURIComponent(row.organizationId)}`;
      const res = await fetch(
        `${base}/internal/v1/mdm/persons/${encodeURIComponent(row.globalPersonId)}/ops-profile${q}`,
        {
          headers: mdmHeaders(token),
          signal: AbortSignal.timeout(15e3)
        }
      );
      if (!res.ok) {
        errors.push({ row, message: `ops-profile HTTP ${res.status}` });
        continue;
      }
      const profile = await res.json();
      if (profile.accessDenied) missing.push(row);
      else alreadyGranted += 1;
    } catch (err) {
      errors.push({
        row,
        message: err instanceof Error ? err.message : "ops-profile failed"
      });
    }
  }
  return { missing, alreadyGranted, skippedInvalid, errors };
}
async function applyMdmPersonAccessGrantBackfill(rows, opts) {
  const token = opts?.serviceToken?.trim() || requireMdmServiceToken();
  const base = (opts?.orchestratorUrl?.trim() || orchBaseUrl()).replace(/\/$/, "");
  let applied = 0;
  let failed = 0;
  for (const raw of rows) {
    const row = normalizeRow(raw);
    if (!row) {
      failed += 1;
      continue;
    }
    try {
      const res = await fetch(
        `${base}/internal/v1/mdm/persons/${encodeURIComponent(row.globalPersonId)}/access-grant`,
        {
          method: "POST",
          headers: mdmHeaders(token),
          body: JSON.stringify({ organizationId: row.organizationId }),
          signal: AbortSignal.timeout(15e3)
        }
      );
      if (res.ok) applied += 1;
      else failed += 1;
    } catch {
      failed += 1;
    }
  }
  return { applied, failed };
}

// scripts/ops/mdm-grant-backfill.clinic.bundle.ts
var apply = process.argv.includes("--apply");
function clinicPublicBaseUrl() {
  return (process.env.ERA_PUBLIC_BASE_URL?.trim() || process.env.NEXT_PUBLIC_APP_URL?.trim() || "").replace(/\/$/, "");
}
async function discoverLocalOrganizationIds(prisma) {
  const rows = await prisma.$queryRaw`
    SELECT DISTINCT "organizationId" AS "organizationId"
    FROM "PatientRef"
    WHERE "globalPersonId" IS NOT NULL
  `;
  return rows.map((r) => r.organizationId).filter(Boolean);
}
async function rowsForOrg(prisma, organizationId) {
  const patients = await prisma.patientRef.findMany({
    where: { organizationId, globalPersonId: { not: null } },
    select: { id: true, organizationId: true, globalPersonId: true }
  });
  return patients.filter((p) => p.globalPersonId?.trim()).map((p) => ({
    organizationId: p.organizationId,
    globalPersonId: p.globalPersonId.trim(),
    localRef: `patientRef:${p.id}`
  }));
}
async function main() {
  const prisma = new import_client.PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"]
  });
  let exitCode = 0;
  try {
    const orgs = await resolveBackfillOrganizationIds({
      satelliteKey: "industry_clinic",
      publicBaseUrl: clinicPublicBaseUrl(),
      discoverLocalOrganizationIds: () => discoverLocalOrganizationIds(prisma)
    });
    let totalMissing = 0;
    let totalGranted = 0;
    let totalErrors = 0;
    let totalApplyFailed = 0;
    for (const organizationId of orgs) {
      const rows = await rowsForOrg(prisma, organizationId);
      const plan = await planMdmPersonAccessGrantBackfill(rows);
      totalGranted += plan.alreadyGranted;
      totalMissing += plan.missing.length;
      totalErrors += plan.errors.length;
      console.log(
        `[${organizationId}] linked=${plan.alreadyGranted + plan.missing.length} granted=${plan.alreadyGranted} missing_grant=${plan.missing.length} skipped=${plan.skippedInvalid} errors=${plan.errors.length}`
      );
      if (plan.errors.length) {
        console.warn(`[${organizationId}] sample error:`, plan.errors[0]?.message);
      }
      if (apply && plan.missing.length) {
        const result = await applyMdmPersonAccessGrantBackfill(plan.missing);
        console.log(`[${organizationId}] applied=${result.applied} failed=${result.failed}`);
        totalApplyFailed += result.failed;
      }
    }
    console.log(
      `Done dryRun=${!apply} orgs=${orgs.length} total_missing_grant=${totalMissing} already_granted=${totalGranted} errors=${totalErrors} apply_failed=${totalApplyFailed}`
    );
    if (totalErrors > 0 || totalApplyFailed > 0) exitCode = 1;
    if (!apply && totalMissing > 0) {
      console.log("Re-run with --apply to upsert PersonAccessGrant rows via orchestrator MDM.");
    }
  } finally {
    await prisma.$disconnect();
  }
  process.exit(exitCode);
}
main().catch((err) => {
  console.error(err);
  process.exit(1);
});
//# sourceMappingURL=mdm-person-access-grant-backfill.cjs.map
