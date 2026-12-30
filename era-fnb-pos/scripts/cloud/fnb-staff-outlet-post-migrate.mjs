#!/usr/bin/env node
/**
 * Post migrate deploy: verify backfill rows exist; push F&B export to orchestrator backfill (27.6.1).
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function exportOrg(organizationId) {
  const rows = await prisma.staffOutletAccess.findMany({
    where: { organizationId },
    include: {
      staff: { select: { cpEmploymentId: true } },
      outlet: { select: { code: true, name: true, commercialRegistryCode: true } },
    },
  });
  const fnbOnlyMap = new Map();
  for (const r of rows) {
    if (r.outlet.commercialRegistryCode?.trim()) continue;
    const key = r.outlet.code;
    fnbOnlyMap.set(key, {
      outletCode: r.outlet.code,
      outletName: r.outlet.name,
      assignmentCount: (fnbOnlyMap.get(key)?.assignmentCount ?? 0) + 1,
    });
  }
  const exportRows = rows
    .filter((r) => r.staff.cpEmploymentId)
    .map((r) => ({
      cpEmploymentId: r.staff.cpEmploymentId,
      outletCode: r.outlet.code,
      isPrimary: r.isPrimary,
    }));
  return { rows: exportRows, fnbOnlyOutlets: [...fnbOnlyMap.values()] };
}

async function main() {
  const rosterWithOutlet = await prisma.staffRoster.count({
    where: { outletId: { not: null }, active: true },
  });
  const accessRows = await prisma.staffOutletAccess.count();
  if (rosterWithOutlet > 0 && accessRows === 0) {
    console.error(
      "staff_outlet_access is empty but active roster rows have outlet_id — migration backfill did not run",
    );
    process.exit(1);
  }

  const base = (process.env.ORCHESTRATOR_URL || process.env.CONTROL_PLANE_URL || "").replace(
    /\/$/,
    "",
  );
  const token =
    process.env.SATELLITE_EVENT_SERVICE_TOKEN?.trim() || // managed-secrets-env:allow deploy operator env, not prod process
    process.env.CONTROL_PLANE_SERVICE_TOKEN?.trim() || // managed-secrets-env:allow deploy operator env, not prod process
    "";
  if (!base || !token) {
    console.log("skip orchestrator staff-outlet backfill (no ORCHESTRATOR_URL or service token)");
    return;
  }

  const orgRows = await prisma.staffRoster.findMany({
    where: { outletId: { not: null } },
    select: { organizationId: true },
    distinct: ["organizationId"],
  });

  for (const { organizationId } of orgRows) {
    const { rows, fnbOnlyOutlets } = await exportOrg(organizationId);
    if (fnbOnlyOutlets.length > 0) {
      console.warn(
        `F&B-only outlets (no CP CommercialOutlet; staff assignments kept; register in Workspace Structure):`,
        fnbOnlyOutlets,
      );
    }
    if (rows.length === 0) continue;
    const res = await fetch(`${base}/v1/internal/workforce/fnb/staff-outlet-access/backfill`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        "x-service-token": token,
      },
      body: JSON.stringify({ organizationId, rows }),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      console.error(`orchestrator backfill ${organizationId} failed: ${res.status} ${text}`);
      process.exit(1);
    }
    const body = await res.json();
    if (body.skipped?.length) {
      console.warn(`orchestrator backfill skipped rows for ${organizationId}:`, body.skipped);
    }
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());