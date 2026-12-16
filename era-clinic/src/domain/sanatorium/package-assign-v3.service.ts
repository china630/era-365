import { Prisma, ProcedureOrderStatus } from "@prisma/client";
import { planAssignV3, type V3PlanInput, type V3Request, type V3Seat } from "@/domain/sanatorium/package-assign-v3-plan";
import { parsePaidPlacementMode } from "@/domain/sanatorium/paid-placement-mode";
import { prisma } from "@/lib/prisma";
import { bakuDateKey, parseBakuDateTime, todayBakuYmd } from "@/lib/baku-day";
import { recordClinicAudit } from "@/lib/satellite-audit";

export class PackageAssignV3Error extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly status = 400,
    readonly board?: V3PlanInput,
  ) {
    super(message);
    this.name = "PackageAssignV3Error";
  }
}

const DEAD: ProcedureOrderStatus[] = [
  ProcedureOrderStatus.CANCELLED,
  ProcedureOrderStatus.NO_SHOW,
  ProcedureOrderStatus.UNPAID_MISSED,
  ProcedureOrderStatus.CLOSED_UNPAID,
];

function addDays(ymd: string, days: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const date = new Date(Date.UTC(y, (m ?? 1) - 1, d ?? 1));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function versionOf(seats: readonly V3Seat[]): string {
  const body = seats
    .map((seat) => `${seat.orderId}@${seat.ymd}T${seat.time}`)
    .sort()
    .join("|");
  return body || "empty";
}

export async function loadAssignV3Board(episodeId: string, now = new Date()): Promise<V3PlanInput & { organizationId: string; patientRefId: string }> {
  const episode = await prisma.clinicalEpisode.findUnique({ where: { id: episodeId } });
  if (!episode) throw new PackageAssignV3Error("Episode not found", "NOT_FOUND", 404);
  const [program, orders, tenant, contraindications] = await Promise.all([
    prisma.programInstance.findUnique({ where: { episodeId } }),
    prisma.procedureOrder.findMany({
      where: { clinicalEpisodeId: episodeId, status: { notIn: DEAD } },
      include: { sites: true },
    }),
    prisma.tenant.findFirst({ where: { organizationId: episode.organizationId } }),
    prisma.patientContraindication.findMany({ where: { episodeId }, select: { bodyPart: true } }),
  ]);
  const codes = [...new Set(orders.map((order) => order.procedureCode))];
  const [types, members] = await Promise.all([
    prisma.procedureType.findMany({
      where: { organizationId: episode.organizationId, ...(codes.length ? { code: { in: codes } } : {}) },
    }),
    prisma.procedureDaySeriesMember.findMany({
      where: { organizationId: episode.organizationId },
      include: { series: true },
    }),
  ]);
  const seriesByCode = new Map(members.map((member) => [member.procedureCode, member.seriesId]));
  const start = program ? bakuDateKey(program.startsOn) : todayBakuYmd(now);
  const end = program ? bakuDateKey(program.endsOn) : addDays(start, 7);
  const closed = new Set(tenant?.closedWeekdays ?? [0]);
  const days: V3PlanInput["days"] = [];
  for (let ymd = start; ymd <= end; ymd = addDays(ymd, 1)) {
    const weekday = new Date(`${ymd}T12:00:00Z`).getUTCDay();
    days.push({ ymd, closed: closed.has(weekday), checkout: ymd === end });
  }
  const blocked = contraindications.map((row) => row.bodyPart.toUpperCase());
  const catalog = types.map((type) => ({
    code: type.code,
    name: type.name,
    blockCode: type.blockCategory ?? "PHYSIO",
    blockName: type.blockCategory ?? "PHYSIO",
    blockOrder: 0,
    inPackageMenu: true,
    allowPaidSameDayRepeat: type.allowPaidSameDayRepeat === true,
    dayCap: 1,
    seriesId: seriesByCode.get(type.code) ?? null,
    rhythm: type.blockCategory === "BATH" ? { baths: 3, rest: 1 } : null,
    blockedBodyParts: blocked,
    price: null,
  }));
  const seats: V3Seat[] = orders.map((order) => ({
    orderId: order.id,
    procedureCode: order.procedureCode,
    procedureName: order.procedureName,
    ymd: bakuDateKey(order.scheduledAt),
    time: bakuDateKey(order.scheduledAt) ? order.scheduledAt.toISOString().slice(11, 16) : "09:00",
    cabin: order.resourceId ?? "",
    staff: order.preferredPractitionerId ?? "",
    inPackage: order.inPackage,
    paid: order.paidAt != null,
    started: order.status === "CHECKED_IN" || order.status === "COMPLETED" || order.checkedInAt != null,
    blockCode: types.find((type) => type.code === order.procedureCode)?.blockCategory ?? "PHYSIO",
    seriesId: seriesByCode.get(order.procedureCode) ?? null,
    bodyPart: order.bodyPart,
  }));
  return {
    todayYmd: todayBakuYmd(now),
    version: versionOf(seats),
    days,
    seats,
    catalog,
    paidPlacementMode: parsePaidPlacementMode(tenant?.paidPlacementMode),
    windows: ["09:00", "09:30", "10:00", "10:30", "11:00", "11:30"],
    organizationId: episode.organizationId,
    patientRefId: episode.patientRefId ?? "",
  };
}

export async function previewPackageAssignV3(episodeId: string, request: V3Request, now = new Date()) {
  const board = await loadAssignV3Board(episodeId, now);
  if (request.baseVersion && request.baseVersion !== board.version) {
    throw new PackageAssignV3Error("Board is stale", "STALE_BOARD", 409, board);
  }
  return planAssignV3(board, request);
}

export async function commitPackageAssignV3(
  episodeId: string,
  request: V3Request,
  actorUserId: string,
  now = new Date(),
) {
  const board = await loadAssignV3Board(episodeId, now);
  if (request.baseVersion && request.baseVersion !== board.version) {
    throw new PackageAssignV3Error("Board is stale", "STALE_BOARD", 409, board);
  }
  const plan = planAssignV3(board, request);
  await prisma.$transaction(async (tx) => {
    for (const orderId of plan.cancelled) {
      if (orderId.startsWith("new:")) continue;
      await tx.procedureOrder.update({
        where: { id: orderId },
        data: { status: "CANCELLED", cancelledAt: now, cancelReason: "v3_stepper" },
      });
    }
    for (const move of plan.moved) {
      const when = parseBakuDateTime(move.ymd, `${move.time}:00`);
      await tx.procedureOrder.update({
        where: { id: move.orderId },
        data: { scheduledAt: when, manuallyAdjusted: true },
      });
    }
    for (const place of plan.placed) {
      const when = parseBakuDateTime(place.ymd, `${place.time}:00`);
      await tx.procedureOrder.create({
        data: {
          organizationId: board.organizationId,
          patientRefId: board.patientRefId,
          clinicalEpisodeId: episodeId,
          procedureCode: place.procedureCode,
          procedureName: board.catalog.find((row) => row.code === place.procedureCode)?.name ?? place.procedureCode,
          scheduledAt: when,
          status: "SCHEDULED",
          inPackage: place.inPackage,
          amountNet: new Prisma.Decimal(0),
        },
      });
    }
  });
  await recordClinicAudit({ userId: actorUserId }, "ClinicalEpisode", episodeId, "package_assign", {
    placed: plan.placed.map((row) => ({ ...row })),
    cancelled: plan.cancelled,
    misses: plan.misses,
    asks: plan.asks,
    actionSources: plan.placed.map((row) => row.actionSource),
  });
  return plan;
}
