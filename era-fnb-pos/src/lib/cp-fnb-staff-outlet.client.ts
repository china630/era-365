import { getSecret } from "@era/satellite-kit/secrets";
import { fnbOpsCodeFromCommercialCode } from "@/lib/commercial-outlet-materialize";
import { requestOrganizationId } from "@/lib/request-organization";
import { listActiveStaffOutletIds } from "@/lib/staff-outlet-access.service";
import { prisma } from "@/lib/prisma";

function orchBase(): string {
  return (
    process.env.ORCHESTRATOR_URL?.trim() ||
    process.env.CONTROL_PLANE_URL?.trim() ||
    ""
  ).replace(/\/$/, "");
}

function serviceToken(): string {
  const own = getSecret("SATELLITE_EVENT_SERVICE_TOKEN").trim();
  if ((process.env.NODE_ENV ?? "").toLowerCase() === "production") {
    if (!own) throw new Error("SATELLITE_EVENT_SERVICE_TOKEN is required in production");
    return own;
  }
  return own || getSecret("CONTROL_PLANE_SERVICE_TOKEN").trim();
}

export async function replaceStaffOutletsOnCp(input: {
  employmentId: string;
  outletCodes: string[];
  primaryOutletCode?: string | null;
  actorEmploymentId?: string | null;
  actorUserId?: string | null;
  organizationId?: string;
  /** Org admin / outlets.manage bypass — internal replace requires actor or elevated. */
  elevated?: boolean;
  /** F&B projection max cpRevision; skip replace when orchestrator is newer. */
  clientFnbRevision?: number;
}): Promise<void> {
  const organizationId = input.organizationId?.trim() || requestOrganizationId();
  const base = orchBase();
  const token = serviceToken();
  if (!base || !token) {
    throw new Error("ORCHESTRATOR_UNAVAILABLE");
  }
  const codes = input.outletCodes.map((c) => fnbOpsCodeFromCommercialCode(c));
  const res = await fetch(
    `${base}/v1/internal/workforce/fnb/staff-outlet-access/replace`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        "x-service-token": token,
      },
      body: JSON.stringify({
        organizationId,
        employmentId: input.employmentId,
        outletCodes: codes,
        primaryOutletCode: input.primaryOutletCode
          ? fnbOpsCodeFromCommercialCode(input.primaryOutletCode)
          : undefined,
        actorUserId: input.actorUserId ?? undefined,
        actorEmploymentId: input.actorEmploymentId ?? undefined,
        elevated: input.elevated === true ? true : undefined,
        clientFnbRevision: input.clientFnbRevision,
      }),
    },
  );
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    if (res.status === 403) {
      throw new Error("CP_STAFF_OUTLET_FORBIDDEN");
    }
    if (res.status === 409 && text.includes("ORCH_REVISION_NEWER")) {
      throw new Error("ORCH_REVISION_NEWER");
    }
    throw new Error(`CP staff-outlet replace ${res.status} ${text.slice(0, 160)}`);
  }
}

export async function fetchCpFnbRegistryOpsCodes(organizationId: string): Promise<string[]> {
  const base = orchBase();
  const token = serviceToken();
  if (!base || !token) return [];
  const res = await fetch(
    `${base}/v1/internal/workforce/fnb/registry-ops-codes?organizationId=${encodeURIComponent(organizationId)}`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        "x-service-token": token,
      },
      signal: AbortSignal.timeout(15_000),
    },
  );
  if (!res.ok) return [];
  const body = (await res.json()) as { codes?: string[] };
  return Array.isArray(body.codes) ? body.codes : [];
}

export async function managedOutletCodesForSessionStaff(
  staffRosterId: string,
): Promise<string[]> {
  const organizationId = requestOrganizationId();
  const ids = await listActiveStaffOutletIds(organizationId, staffRosterId);
  if (ids.length === 0) return [];
  const outlets = await prisma.outlet.findMany({
    where: { id: { in: ids } },
    select: { code: true },
  });
  return outlets.map((o) => o.code);
}