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
  managedOutletCodes?: string[];
}): Promise<void> {
  const organizationId = requestOrganizationId();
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
        managedOutletCodes: input.managedOutletCodes?.map((c) =>
          fnbOpsCodeFromCommercialCode(c),
        ),
      }),
    },
  );
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`CP staff-outlet replace ${res.status} ${text.slice(0, 160)}`);
  }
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