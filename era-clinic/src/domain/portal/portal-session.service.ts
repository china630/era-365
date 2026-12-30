import { prisma } from "@/lib/prisma";
import { runWithSatelliteTenant } from "@era/satellite-kit";
import { collectFromClinicPool } from "@/lib/clinic-pool-tenant";

export type PortalLabResultLine = {
  code: string;
  name?: string | null;
  value: string;
  unit?: string | null;
  flag?: string | null;
};

export type PortalLabOrderResult = {
  id: string;
  testCode: string;
  publishedAt: string | null;
  completedAt: string | null;
  results: PortalLabResultLine[];
};

export type PortalAppointmentSummary = {
  id: string;
  scheduledAt: string;
  status: string;
  mode: string;
  videoRoomUrl: string | null;
  practitionerName: string;
  durationMinutes: number;
};

export async function findPatientRefsByGlobalPersonId(globalPersonId: string) {
  return collectFromClinicPool(async () =>
    prisma.patientRef.findMany({
      where: { globalPersonId },
      select: { id: true, organizationId: true, fullName: true },
    }),
  );
}

export async function listPublishedPortalLabResultsForPatients(
  patients: Array<{ id: string; organizationId: string }>,
): Promise<PortalLabOrderResult[]> {
  const byOrg = new Map<string, string[]>();
  for (const patient of patients) {
    const list = byOrg.get(patient.organizationId) ?? [];
    list.push(patient.id);
    byOrg.set(patient.organizationId, list);
  }
  const merged: PortalLabOrderResult[] = [];
  for (const [organizationId, patientRefIds] of byOrg) {
    const chunk = await runWithSatelliteTenant({ organizationId }, async () =>
      listPublishedPortalLabResults(patientRefIds),
    );
    merged.push(...chunk);
  }
  return merged.sort((a, b) => (b.completedAt ?? "").localeCompare(a.completedAt ?? ""));
}

export async function listPortalAppointmentsForPatients(
  patients: Array<{ id: string; organizationId: string }>,
  entitledOrgs: string[],
): Promise<PortalAppointmentSummary[]> {
  const entitled = new Set(entitledOrgs);
  const byOrg = new Map<string, string[]>();
  for (const patient of patients) {
    if (!entitled.has(patient.organizationId)) continue;
    const list = byOrg.get(patient.organizationId) ?? [];
    list.push(patient.id);
    byOrg.set(patient.organizationId, list);
  }
  const merged: PortalAppointmentSummary[] = [];
  for (const [organizationId, patientRefIds] of byOrg) {
    const chunk = await runWithSatelliteTenant({ organizationId }, async () =>
      listPortalAppointments(patientRefIds, [organizationId]),
    );
    merged.push(...chunk);
  }
  return merged.sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
}

export async function listPublishedPortalLabResults(patientRefIds: string[]): Promise<PortalLabOrderResult[]> {
  const orders = await prisma.labOrder.findMany({
    where: {
      patientRefId: { in: patientRefIds },
      status: "COMPLETED",
      publishedAt: { not: null },
    },
    select: {
      id: true,
      testCode: true,
      completedAt: true,
      publishedAt: true,
      resultJson: true,
      items: {
        select: {
          results: {
            select: {
              code: true,
              label: true,
              value: true,
              unit: true,
              flag: true,
            },
            orderBy: { code: "asc" },
          },
        },
      },
    },
    orderBy: { completedAt: "desc" },
    take: 20,
  });

  return orders.map((order) => {
    const fromRows: PortalLabResultLine[] = order.items.flatMap((item) =>
      item.results.map((r) => ({
        code: r.code,
        name: r.label,
        value: r.value,
        unit: r.unit,
        flag: r.flag,
      })),
    );
    let results = fromRows;
    if (results.length === 0 && order.resultJson) {
      try {
        const parsed = JSON.parse(order.resultJson) as Array<{
          code?: string;
          name?: string;
          value?: string;
          unit?: string;
          flag?: string;
        }>;
        if (Array.isArray(parsed)) {
          results = parsed
            .filter((row) => row.code && row.value)
            .map((row) => ({
              code: row.code!,
              name: row.name ?? row.code,
              value: row.value!,
              unit: row.unit ?? null,
              flag: row.flag ?? null,
            }));
        }
      } catch {
        /* legacy malformed snapshot */
      }
    }
    return {
      id: order.id,
      testCode: order.testCode,
      publishedAt: order.publishedAt?.toISOString() ?? null,
      completedAt: order.completedAt?.toISOString() ?? null,
      results,
    };
  });
}

/** Upcoming and recent appointments for entitled patient refs (read-only portal). */
export async function listPortalAppointments(
  patientRefIds: string[],
  organizationIds: string[],
): Promise<PortalAppointmentSummary[]> {
  const now = new Date();
  const from = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const rows = await prisma.appointment.findMany({
    where: {
      patientRefId: { in: patientRefIds },
      organizationId: { in: organizationIds },
      status: { notIn: ["CANCELLED"] },
      scheduledAt: { gte: from },
    },
    select: {
      id: true,
      scheduledAt: true,
      status: true,
      mode: true,
      videoRoomUrl: true,
      durationMinutes: true,
      practitioner: { select: { fullName: true } },
    },
    orderBy: { scheduledAt: "asc" },
    take: 30,
  });
  return rows.map((row) => ({
    id: row.id,
    scheduledAt: row.scheduledAt.toISOString(),
    status: row.status,
    mode: row.mode,
    videoRoomUrl: row.videoRoomUrl,
    practitionerName: row.practitioner.fullName,
    durationMinutes: row.durationMinutes,
  }));
}