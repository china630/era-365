/**
 * Paid doctor-visit windows: create on payment, auto-apply on later visits,
 * revoke on payment reverse, expire without refund.
 */
import { prisma } from "@/lib/prisma";
import { requestOrganizationId } from "@/lib/request-organization";
import { bakuDateKey, todayBakuYmd } from "@/lib/baku-day";
import { getClinicSettings } from "@/domain/settings/settings.service";
import {
  badgeKindForEntitlement,
  clampPaidVisitValidityDays,
  entitlementCoversFollowUp,
  isPaidDoctorVisitServiceCode,
  isPaidVisitDateActive,
  paidVisitDaysLeft,
  paidVisitValidUntilInstant,
  parsePaidVisitMode,
  type PaidVisitBadge,
  type VisitContextCode,
} from "@/domain/visit/paid-visit-entitlement";

export async function findOpenClinicalEpisodeId(patientRefId: string): Promise<string | null> {
  const episode = await prisma.clinicalEpisode.findFirst({
    where: { patientRefId, status: "OPEN" },
    orderBy: { openedAt: "desc" },
    select: { id: true },
  });
  return episode?.id ?? null;
}

export async function expireStalePaidVisitEntitlements(asOf = new Date()): Promise<number> {
  const orgId = requestOrganizationId();
  const today = todayBakuYmd(asOf);
  const rows = await prisma.paidVisitEntitlement.findMany({
    where: { organizationId: orgId, status: "ACTIVE" },
    select: { id: true, validUntil: true },
  });
  const staleIds = rows.filter((row) => bakuDateKey(row.validUntil) < today).map((row) => row.id);
  if (!staleIds.length) return 0;
  const result = await prisma.paidVisitEntitlement.updateMany({
    where: { id: { in: staleIds }, status: "ACTIVE" },
    data: { status: "EXPIRED" },
  });
  return result.count;
}

export async function findActivePaidVisitEntitlement(input: {
  patientRefId: string;
  practitionerId: string;
  asOf?: Date;
}) {
  await expireStalePaidVisitEntitlements(input.asOf);
  const orgId = requestOrganizationId();
  const rows = await prisma.paidVisitEntitlement.findMany({
    where: {
      organizationId: orgId,
      patientRefId: input.patientRefId,
      practitionerId: input.practitionerId,
      status: "ACTIVE",
    },
    include: {
      practitioner: { select: { id: true, fullName: true, lastName: true } },
    },
    orderBy: { validUntil: "desc" },
  });
  return (
    rows.find((row) =>
      entitlementCoversFollowUp({
        status: row.status,
        mode: row.mode,
        usedVisitsCount: row.usedVisitsCount,
        validUntil: row.validUntil,
        asOf: input.asOf,
      }),
    ) ?? null
  );
}

export async function lookupPaidVisitWindow(input: {
  patientRefId: string;
  practitionerId: string;
}) {
  const entitlement = await findActivePaidVisitEntitlement(input);
  const openEpisodeId = await findOpenClinicalEpisodeId(input.patientRefId);
  if (!entitlement) {
    return {
      covered: false as const,
      openEpisodeId,
      suggestedVisitContext: (openEpisodeId ? "ADDITIONAL_IN_COURSE" : "STANDALONE") as VisitContextCode,
    };
  }
  return {
    covered: true as const,
    openEpisodeId,
    suggestedVisitContext: (openEpisodeId ? "ADDITIONAL_IN_COURSE" : "STANDALONE") as VisitContextCode,
    entitlement: {
      id: entitlement.id,
      mode: entitlement.mode,
      validUntil: entitlement.validUntil.toISOString(),
      validUntilYmd: bakuDateKey(entitlement.validUntil),
      paidAtYmd: bakuDateKey(entitlement.validFrom),
      daysLeft: paidVisitDaysLeft(entitlement.validUntil),
      usedVisitsCount: entitlement.usedVisitsCount,
      doctorName: entitlement.practitioner.fullName,
      serviceCode: entitlement.serviceCode,
    },
  };
}

export async function maybeApplyPaidVisitWindow(input: {
  patientRefId: string;
  practitionerId: string;
  serviceCode: string | null | undefined;
  forceNewPaid?: boolean;
}): Promise<{
  entitlementId: string;
  amountNet: 0;
  settledAt: Date;
} | null> {
  if (input.forceNewPaid) return null;
  if (!isPaidDoctorVisitServiceCode(input.serviceCode)) return null;
  const entitlement = await findActivePaidVisitEntitlement({
    patientRefId: input.patientRefId,
    practitionerId: input.practitionerId,
  });
  if (!entitlement) return null;
  return {
    entitlementId: entitlement.id,
    amountNet: 0,
    settledAt: new Date(),
  };
}

export async function consumePaidVisitWindow(entitlementId: string): Promise<void> {
  await prisma.paidVisitEntitlement.update({
    where: { id: entitlementId },
    data: { usedVisitsCount: { increment: 1 } },
  });
}

export async function createPaidVisitEntitlementForVisit(visitId: string): Promise<void> {
  const visit = await prisma.visit.findUnique({
    where: { id: visitId },
    include: { serviceLines: { orderBy: { id: "asc" }, take: 1 } },
  });
  if (!visit || !visit.settledAt) return;
  if (visit.entitlementId) return;
  if (!(Number(visit.amountNet) > 0)) return;
  const serviceCode = visit.serviceLines[0]?.serviceCode ?? "";
  if (!isPaidDoctorVisitServiceCode(serviceCode)) return;

  const existing = await prisma.paidVisitEntitlement.findUnique({
    where: { sourceVisitId: visit.id },
  });
  if (existing) {
    if (existing.status === "REVOKED") {
      const settings = await getClinicSettings();
      const paidAt = visit.paidAt ?? visit.settledAt;
      await prisma.paidVisitEntitlement.update({
        where: { id: existing.id },
        data: {
          status: "ACTIVE",
          validFrom: paidAt,
          validUntil: paidVisitValidUntilInstant(
            paidAt,
            clampPaidVisitValidityDays(settings.paidVisitValidityDays),
          ),
          mode: parsePaidVisitMode(settings.paidVisitDefaultMode),
          usedVisitsCount: 0,
          amountNet: visit.amountNet,
        },
      });
    }
    return;
  }

  const settings = await getClinicSettings();
  const paidAt = visit.paidAt ?? visit.settledAt;
  await prisma.paidVisitEntitlement.create({
    data: {
      organizationId: visit.organizationId,
      patientRefId: visit.patientRefId,
      practitionerId: visit.practitionerId,
      serviceCode,
      sourceVisitId: visit.id,
      clinicalEpisodeId: visit.clinicalEpisodeId,
      mode: parsePaidVisitMode(settings.paidVisitDefaultMode),
      validFrom: paidAt,
      validUntil: paidVisitValidUntilInstant(
        paidAt,
        clampPaidVisitValidityDays(settings.paidVisitValidityDays),
      ),
      status: "ACTIVE",
      usedVisitsCount: 0,
      amountNet: visit.amountNet,
    },
  });
}

export async function revokePaidVisitEntitlementForVisit(visitId: string): Promise<void> {
  const entitlement = await prisma.paidVisitEntitlement.findUnique({
    where: { sourceVisitId: visitId },
  });
  if (!entitlement || entitlement.status === "REVOKED") return;
  await prisma.paidVisitEntitlement.update({
    where: { id: entitlement.id },
    data: { status: "REVOKED" },
  });
}

export async function paidVisitWindowForVisit(visitId: string): Promise<{
  validUntilYmd: string;
  status: string;
} | null> {
  const entitlement = await prisma.paidVisitEntitlement.findUnique({
    where: { sourceVisitId: visitId },
    select: { validUntil: true, status: true },
  });
  if (!entitlement) return null;
  return { validUntilYmd: bakuDateKey(entitlement.validUntil), status: entitlement.status };
}

export async function listPaidVisitBadgesForPatients(
  patientRefIds: string[],
): Promise<Map<string, PaidVisitBadge[]>> {
  const out = new Map<string, PaidVisitBadge[]>();
  if (!patientRefIds.length) return out;
  await expireStalePaidVisitEntitlements();
  const orgId = requestOrganizationId();

  const [entitlements, unpaid] = await Promise.all([
    prisma.paidVisitEntitlement.findMany({
      where: {
        organizationId: orgId,
        patientRefId: { in: patientRefIds },
        status: { in: ["ACTIVE", "EXPIRED"] },
      },
      include: { practitioner: { select: { fullName: true, lastName: true } } },
      orderBy: { validUntil: "desc" },
    }),
    prisma.visit.findMany({
      where: {
        organizationId: orgId,
        patientRefId: { in: patientRefIds },
        amountNet: { gt: 0 },
        settledAt: null,
        status: { not: "CANCELLED" },
        entitlementId: null,
      },
      include: {
        practitioner: { select: { id: true, fullName: true } },
        serviceLines: { take: 1, select: { serviceCode: true } },
      },
    }),
  ]);

  for (const row of entitlements) {
    const kind = badgeKindForEntitlement({ status: row.status, validUntil: row.validUntil });
    if (!kind) continue;
    if (kind === "EXPIRED") {
      const completed = await prisma.visit.count({
        where: {
          patientRefId: row.patientRefId,
          practitionerId: row.practitionerId,
          status: "COMPLETED",
          OR: [{ id: row.sourceVisitId }, { entitlementId: row.id }],
        },
      });
      if (completed > 0) continue;
    }
    const list = out.get(row.patientRefId) ?? [];
    list.push({
      kind,
      practitionerId: row.practitionerId,
      doctorName: row.practitioner.lastName?.trim() || row.practitioner.fullName,
      validUntilYmd: bakuDateKey(row.validUntil),
      paidAtYmd: bakuDateKey(row.validFrom),
      daysLeft: paidVisitDaysLeft(row.validUntil),
      usedVisitsCount: row.usedVisitsCount,
    });
    out.set(row.patientRefId, list);
  }

  for (const visit of unpaid) {
    const code = visit.serviceLines[0]?.serviceCode;
    if (!isPaidDoctorVisitServiceCode(code)) continue;
    const list = out.get(visit.patientRefId) ?? [];
    if (list.some((badge) => badge.kind === "AWAITING" && badge.practitionerId === visit.practitionerId)) {
      continue;
    }
    list.push({
      kind: "AWAITING",
      practitionerId: visit.practitionerId,
      doctorName: visit.practitioner.fullName,
      validUntilYmd: null,
      paidAtYmd: null,
      daysLeft: null,
      usedVisitsCount: 0,
    });
    out.set(visit.patientRefId, list);
  }

  return out;
}

export async function listExpiredPaidVisits(input: {
  from?: string;
  to?: string;
  q?: string;
}) {
  await expireStalePaidVisitEntitlements();
  const orgId = requestOrganizationId();
  const rows = await prisma.paidVisitEntitlement.findMany({
    where: {
      organizationId: orgId,
      status: { in: ["EXPIRED", "REVOKED"] },
    },
    include: {
      patientRef: { select: { fullName: true, refCode: true } },
      practitioner: { select: { fullName: true } },
      sourceVisit: { select: { status: true, amountNet: true, paidAt: true, settledAt: true } },
    },
    orderBy: { validUntil: "desc" },
    take: 500,
  });

  const needle = input.q?.trim().toLowerCase() ?? "";
  return rows
    .filter((row) => {
      const until = bakuDateKey(row.validUntil);
      if (input.from && until < input.from) return false;
      if (input.to && until > input.to) return false;
      if (!needle) return true;
      const hay = `${row.patientRef.fullName} ${row.patientRef.refCode} ${row.practitioner.fullName} ${row.serviceCode}`.toLowerCase();
      return hay.includes(needle);
    })
    .map((row) => ({
      id: row.id,
      patientName: row.patientRef.fullName,
      patientRefCode: row.patientRef.refCode,
      doctorName: row.practitioner.fullName,
      serviceCode: row.serviceCode,
      amountNet: Number(row.amountNet),
      paidAt: (row.sourceVisit.paidAt ?? row.validFrom).toISOString(),
      expiredAt: row.validUntil.toISOString(),
      expiredAtYmd: bakuDateKey(row.validUntil),
      status: row.status,
      notes:
        row.status === "REVOKED"
          ? "Payment reversed"
          : row.sourceVisit.status === "COMPLETED"
            ? "Window ended after a completed visit"
            : "Expired without a completed visit",
      usedVisitsCount: row.usedVisitsCount,
      stillActiveByDate: isPaidVisitDateActive(row.validUntil),
    }));
}

export function visitPaymentBadge(visit: {
  amountNet: unknown;
  settledAt: Date | null;
  entitlementId: string | null;
  entitlementValidUntil?: Date | null;
}): "AWAITING" | "COVERED" | "PAID_WINDOW" | null {
  if (Number(visit.amountNet) > 0 && !visit.settledAt) return "AWAITING";
  if (visit.entitlementId) return "COVERED";
  if (visit.settledAt && visit.entitlementValidUntil) return "PAID_WINDOW";
  return null;
}
