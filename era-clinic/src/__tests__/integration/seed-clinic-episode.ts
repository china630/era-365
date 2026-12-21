import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { enterRequestTenant } from "@/lib/request-organization";
import { addBakuDays, bakuDayBounds, todayBakuYmd } from "@/lib/baku-day";

const LANE_OFF = JSON.stringify({
  procedures: { anamnesis: false, complaints: false, diagnoses: false },
  labs: { anamnesis: false, complaints: false, diagnoses: false },
  visits: { anamnesis: false, complaints: false, diagnoses: false },
});

export type SeededClinicEpisode = {
  organizationId: string;
  episodeId: string;
  instanceId: string;
  patientRefId: string;
  doctorId: string;
  masseurAId: string;
  masseurBId: string;
  cabinId: string;
  openCode: string;
  fixedCode: string;
  visitCode: string;
  visitServiceCode: string;
  replaceCode: string;
  extraCode: string;
  openTypeId: string;
  fixedTypeId: string;
  replaceTypeId: string;
  extraTypeId: string;
};

function ymdAt(ymd: string, hour: number): Date {
  return new Date(`${ymd}T${String(hour).padStart(2, "0")}:00:00+04:00`);
}

export async function seedClinicEpisode(opts?: {
  quotaTotal?: number;
  noShowBurnsQuota?: boolean;
  extraProcedureRoute?: "PLAN_BEFORE_PAY" | "HOLD_UNTIL_PAY";
  withCabin?: boolean;
}): Promise<SeededClinicEpisode> {
  const tag = randomBytes(4).toString("hex");
  const organizationId = `orgit${tag}`;
  enterRequestTenant(organizationId);
  const quotaTotal = opts?.quotaTotal ?? 4;
  const today = todayBakuYmd();
  const startsOn = ymdAt(addBakuDays(today, -1), 12);
  const endsOn = ymdAt(addBakuDays(today, 20), 12);
  const openCode = `IT-OPEN-${tag}`;
  const fixedCode = `IT-FIXED-${tag}`;
  const visitCode = `IT-VISIT-${tag}`;
  const visitServiceCode = `IT-VSVC-${tag}`;
  const replaceCode = `IT-REPL-${tag}`;
  const extraCode = `IT-EXTRA-${tag}`;

  await prisma.tenant.create({
    data: {
      organizationId,
      code: `IT-${tag}`,
      name: `Integration ${tag}`,
      laneGateJson: LANE_OFF,
      noShowBurnsQuota: opts?.noShowBurnsQuota !== false,
      extraProcedureRoute: opts?.extraProcedureRoute ?? "PLAN_BEFORE_PAY",
      closedWeekdays: [],
    },
  });
  const patient = await prisma.patientRef.create({
    data: {
      organizationId,
      refCode: `P-${tag}`,
      fullName: "Integration Guest",
      sex: "MALE",
    },
  });
  const doctor = await prisma.practitioner.create({
    data: {
      organizationId,
      code: `DOC-${tag}`,
      fullName: "Integration Doctor",
      staffKind: "DOCTOR",
    },
  });
  const masseurA = await prisma.practitioner.create({
    data: {
      organizationId,
      code: `MSA-${tag}`,
      fullName: "Integration Masseur A",
      staffKind: "MASSAGE",
    },
  });
  const masseurB = await prisma.practitioner.create({
    data: {
      organizationId,
      code: `MSB-${tag}`,
      fullName: "Integration Masseur B",
      staffKind: "MASSAGE",
    },
  });
  const cabin = await prisma.resource.create({
    data: {
      organizationId,
      code: `CAB-${tag}`,
      name: "Integration cabin",
      kind: "ROOM",
      sexAudience: "ANY",
    },
  });
  const episode = await prisma.clinicalEpisode.create({
    data: {
      organizationId,
      patientRefId: patient.id,
      status: "OPEN",
      patientOrigin: "IN_HOUSE",
    },
  });
  await prisma.episodeCareDoctor.create({
    data: { organizationId, episodeId: episode.id, practitionerId: doctor.id },
  });
  const template = await prisma.programTemplate.create({
    data: {
      organizationId,
      code: `PKG-${tag}`,
      name: "Integration package",
      durationDays: 14,
    },
  });
  const types = [
    { code: openCode, name: "Open procedure", openAttendance: true, resourceKind: undefined },
    { code: fixedCode, name: "Fixed procedure", openAttendance: false, resourceKind: "ROOM" as const },
    { code: replaceCode, name: "Replace procedure", openAttendance: true, resourceKind: undefined },
    { code: extraCode, name: "Extra procedure", openAttendance: true, resourceKind: undefined },
  ];
  const createdTypes: Record<string, string> = {};
  for (const row of types) {
    const type = await prisma.procedureType.create({
      data: {
        organizationId,
        code: row.code,
        name: row.name,
        openAttendance: row.openAttendance,
        ...(row.resourceKind ? { resourceKind: row.resourceKind } : {}),
        needsSite: false,
        durationMin: 30,
      },
    });
    createdTypes[row.code] = type.id;
  }
  await prisma.practitionerSkill.createMany({
    data: [masseurA.id, masseurB.id].flatMap((practitionerId) =>
      [createdTypes[fixedCode], createdTypes[openCode], createdTypes[replaceCode], createdTypes[extraCode]].map((procedureTypeId) => ({
        organizationId,
        practitionerId,
        procedureTypeId: procedureTypeId!,
      })),
    ),
  });
  const lines = [
    { code: openCode, name: "Open procedure", fulfillment: "PROCEDURE_ORDER" },
    { code: fixedCode, name: "Fixed procedure", fulfillment: "PROCEDURE_ORDER" },
    { code: visitCode, name: "Visit block", fulfillment: "VISIT" },
    { code: replaceCode, name: "Replace procedure", fulfillment: "PROCEDURE_ORDER" },
  ];
  for (const [index, line] of lines.entries()) {
    await prisma.programTemplateProcedure.create({
      data: {
        organizationId,
        templateId: template.id,
        procedureCode: line.code,
        procedureName: line.name,
        quotaTotal,
        fulfillment: line.fulfillment,
        fulfillmentExplicit: true,
        showInProcedures: true,
        allowReplace: true,
        procedureOrder: index,
        quotaBasis: "PER_STAY",
      },
    });
  }
  await prisma.programTemplateBlockMember.create({
    data: {
      organizationId,
      templateId: template.id,
      blockCode: visitCode,
      procedureCode: visitServiceCode,
    },
  });
  const snapshot = {
    version: 1,
    members: [{ blockCode: visitCode, procedureCode: visitServiceCode }],
    procedures: lines.map((line, index) => ({
      procedureCode: line.code,
      showInProcedures: true,
      allowReplace: true,
      fulfillment: line.fulfillment,
      procedureOrder: index,
    })),
    knots: [],
  };
  const instance = await prisma.programInstance.create({
    data: {
      organizationId,
      templateId: template.id,
      episodeId: episode.id,
      programCode: `PKG-${tag}`,
      startsOn,
      endsOn,
      entitlementSnapshot: snapshot,
    },
  });
  for (const line of lines) {
    await prisma.programProcedureBalance.create({
      data: {
        organizationId,
        instanceId: instance.id,
        procedureCode: line.code,
        quotaTotal,
        quotaUsed: 0,
      },
    });
  }
  await prisma.serviceCatalogCache.create({
    data: {
      organizationId,
      code: extraCode,
      description: "Integration extra",
      amount: 18,
      listAmount: 18,
      kind: "PROCEDURE",
    },
  });
  if (opts?.withCabin === false) {
    await prisma.resource.delete({ where: { id: cabin.id } });
  }
  void bakuDayBounds;
  return {
    organizationId,
    episodeId: episode.id,
    instanceId: instance.id,
    patientRefId: patient.id,
    doctorId: doctor.id,
    masseurAId: masseurA.id,
    masseurBId: masseurB.id,
    cabinId: opts?.withCabin === false ? "" : cabin.id,
    openCode,
    fixedCode,
    visitCode,
    visitServiceCode,
    replaceCode,
    extraCode,
    openTypeId: createdTypes[openCode]!,
    fixedTypeId: createdTypes[fixedCode]!,
    replaceTypeId: createdTypes[replaceCode]!,
    extraTypeId: createdTypes[extraCode]!,
  };
}

export async function countOrders(episodeId: string, procedureCode?: string) {
  return prisma.procedureOrder.count({
    where: {
      clinicalEpisodeId: episodeId,
      ...(procedureCode ? { procedureCode } : {}),
    },
  });
}
