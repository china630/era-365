/**
 * Reception / doctor create of a paid VISIT-* cheque, with optional window cover.
 */
import { isValidAzFin, lookupGlobalPersonByFin } from "@era/satellite-kit";
import { prisma } from "@/lib/prisma";
import { requestOrganizationId } from "@/lib/request-organization";
import { parseBakuDateTime } from "@/lib/baku-day";
import { createPatient } from "@/domain/patient/patient.service";
import { resolveEntitlementCharge } from "@/domain/sanatorium/entitlement-charge.service";
import {
  isPaidDoctorVisitServiceCode,
  parseVisitContext,
  type VisitContextCode,
} from "@/domain/visit/paid-visit-entitlement";
import {
  consumePaidVisitWindow,
  findOpenClinicalEpisodeId,
  lookupPaidVisitWindow,
  maybeApplyPaidVisitWindow,
} from "@/domain/visit/paid-visit-entitlement.service";

export class PaidDoctorVisitError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly status = 400,
  ) {
    super(message);
  }
}

export async function listPaidVisitDoctors() {
  const orgId = requestOrganizationId();
  return prisma.practitioner.findMany({
    where: { organizationId: orgId, active: true, staffKind: "DOCTOR" },
    select: { id: true, code: true, fullName: true },
    orderBy: { fullName: "asc" },
  });
}

export async function searchPaidVisitPatients(q: string) {
  const needle = q.trim();
  if (needle.length < 2) return [];
  const orgId = requestOrganizationId();
  const hits = await prisma.patientRef.findMany({
    where: {
      organizationId: orgId,
      OR: [
        { fullName: { contains: needle, mode: "insensitive" } },
        { firstName: { contains: needle, mode: "insensitive" } },
        { lastName: { contains: needle, mode: "insensitive" } },
        { refCode: { contains: needle, mode: "insensitive" } },
        { phone: { contains: needle, mode: "insensitive" } },
        {
          episodes: {
            some: { roomNumber: { contains: needle, mode: "insensitive" } },
          },
        },
      ],
    },
    select: { id: true, refCode: true, fullName: true },
    take: 20,
    orderBy: { fullName: "asc" },
  });
  if (isValidAzFin(needle)) {
    try {
      const found = await lookupGlobalPersonByFin(needle, {
        requesterOrgId: orgId,
        purpose: "paid-visit-search",
      });
      if (found.globalPersonId) {
        const byFin = await prisma.patientRef.findFirst({
          where: { organizationId: orgId, globalPersonId: found.globalPersonId },
          select: { id: true, refCode: true, fullName: true },
        });
        if (byFin && !hits.some((row) => row.id === byFin.id)) hits.unshift(byFin);
      }
    } catch {
      // MDM lookup is optional for the desk search; name/room hits still return.
    }
  }
  return hits;
}

export async function listPaidVisitCatalog() {
  const orgId = requestOrganizationId();
  const rows = await prisma.diagnosticService.findMany({
    where: { organizationId: orgId, active: true, kind: "visit" },
    select: {
      code: true,
      serviceCode: true,
      titleAz: true,
      titleRu: true,
      titleEn: true,
    },
    orderBy: { code: "asc" },
  });
  const out = [];
  for (const row of rows) {
    const sellable = row.serviceCode || row.code;
    if (!isPaidDoctorVisitServiceCode(sellable) && !isPaidDoctorVisitServiceCode(row.code)) {
      continue;
    }
    const code = isPaidDoctorVisitServiceCode(sellable) ? sellable : row.code;
    const charge = await resolveEntitlementCharge({
      patientOrigin: "WALK_IN",
      serviceCode: code,
    });
    out.push({
      code,
      titleAz: row.titleAz,
      titleRu: row.titleRu,
      titleEn: row.titleEn,
      amountNet: charge.priceMissing ? 0 : charge.amountNet,
    });
  }
  return out;
}

export async function createPaidDoctorVisit(input: {
  patientRefId?: string;
  newPatient?: {
    firstName: string;
    lastName: string;
    sex?: "MALE" | "FEMALE" | "UNKNOWN";
    phone?: string;
    finCode?: string;
    passportNumber?: string;
    issuingCountry?: string;
  };
  practitionerId: string;
  serviceCode: string;
  visitContext?: string | null;
  scheduledAt?: string | null;
  forceNewPaid?: boolean;
}) {
  const orgId = requestOrganizationId();
  if (!isPaidDoctorVisitServiceCode(input.serviceCode)) {
    throw new PaidDoctorVisitError("Service must be a paid VISIT-* code", "INVALID_SERVICE");
  }
  const practitioner = await prisma.practitioner.findFirst({
    where: { id: input.practitionerId, organizationId: orgId, active: true },
  });
  if (!practitioner) {
    throw new PaidDoctorVisitError("Practitioner not found", "NOT_FOUND", 404);
  }

  let patientRefId = input.patientRefId?.trim() || "";
  if (!patientRefId && input.newPatient) {
    const created = await createPatient({
      firstName: input.newPatient.firstName,
      lastName: input.newPatient.lastName,
      sex: input.newPatient.sex,
      phone: input.newPatient.phone,
      finCode: input.newPatient.finCode,
      passportNumber: input.newPatient.passportNumber,
      issuingCountry: input.newPatient.issuingCountry,
    });
    patientRefId = created.id;
  }
  if (!patientRefId) {
    throw new PaidDoctorVisitError("Patient is required", "PATIENT_REQUIRED");
  }
  const patient = await prisma.patientRef.findFirst({
    where: { id: patientRefId, organizationId: orgId },
  });
  if (!patient) throw new PaidDoctorVisitError("Patient not found", "NOT_FOUND", 404);

  const episode = await prisma.clinicalEpisode.findFirst({
    where: { patientRefId, status: "OPEN" },
    orderBy: { openedAt: "desc" },
  });
  const clinicalEpisodeId = episode?.id ?? (await findOpenClinicalEpisodeId(patientRefId));
  const visitContext: VisitContextCode =
    parseVisitContext(input.visitContext) ??
    (clinicalEpisodeId ? "ADDITIONAL_IN_COURSE" : "STANDALONE");

  const charge = await resolveEntitlementCharge({
    patientOrigin: episode?.patientOrigin === "IN_HOUSE" ? "IN_HOUSE" : "WALK_IN",
    serviceCode: input.serviceCode,
  });
  if (charge.priceMissing || !(charge.amountNet > 0)) {
    throw new PaidDoctorVisitError("Visit has no price", "NO_PRICE");
  }

  const covered = await maybeApplyPaidVisitWindow({
    patientRefId,
    practitionerId: practitioner.id,
    serviceCode: input.serviceCode,
    forceNewPaid: input.forceNewPaid,
  });

  let appointmentId: string | undefined;
  const when = input.scheduledAt?.trim();
  if (when) {
    const [ymdPart, timePartRaw] = when.includes("T") ? when.split("T") : [when, ""];
    const hmRaw = (timePartRaw ?? "").trim().slice(0, 5);
    const hm = /^\d{2}:\d{2}$/.test(hmRaw) ? hmRaw : "09:00";
    const at = parseBakuDateTime(ymdPart!, hm);
    const appt = await prisma.appointment.create({
      data: {
        organizationId: orgId,
        patientRefId,
        practitionerId: practitioner.id,
        scheduledAt: at,
        status: "SCHEDULED",
      },
    });
    appointmentId = appt.id;
  }

  const origin = episode?.patientOrigin === "IN_HOUSE" ? "IN_HOUSE" : "WALK_IN";
  const catalog = await prisma.diagnosticService.findFirst({
    where: {
      organizationId: orgId,
      OR: [{ code: input.serviceCode }, { serviceCode: input.serviceCode }],
    },
    select: { titleAz: true, titleRu: true, titleEn: true },
  });
  const title =
    catalog?.titleAz?.trim() ||
    catalog?.titleRu?.trim() ||
    catalog?.titleEn?.trim() ||
    input.serviceCode;

  const visit = await prisma.visit.create({
    data: {
      organizationId: orgId,
      patientRefId,
      practitionerId: practitioner.id,
      clinicalEpisodeId: clinicalEpisodeId ?? undefined,
      appointmentId,
      status: "IN_PROGRESS",
      patientOrigin: origin,
      billingTarget: origin === "WALK_IN" ? "SETTLEMENT_HUB" : "HOTEL_FOLIO",
      visitContext,
      entitlementId: covered?.entitlementId,
      amountNet: covered ? 0 : charge.amountNet,
      settledAt: covered?.settledAt,
      paidAt: covered?.settledAt,
      reservationId: episode?.reservationId ?? undefined,
      serviceLines: {
        create: {
          organizationId: orgId,
          serviceCode: input.serviceCode,
          description: title,
          amount: covered ? 0 : charge.amountNet,
          inPackage: false,
        },
      },
    },
    include: { serviceLines: true, practitioner: true, patientRef: true },
  });
  if (covered) await consumePaidVisitWindow(covered.entitlementId);

  const window = await lookupPaidVisitWindow({
    patientRefId,
    practitionerId: practitioner.id,
  });

  return {
    visit,
    covered: Boolean(covered),
    amountNet: Number(visit.amountNet),
    window,
  };
}
