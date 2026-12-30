import { Prisma, ProcedureOrderStatus } from "@prisma/client";
import { loadCatalogDisplayNameMap } from "@/domain/catalog/catalog-display-name.service";
import {
  legalMoveTargets,
  planAssignV3,
  v3PlanInputWithRequestStart,
  type V3CatalogRow,
  type V3Plan,
  type V3PlanInput,
  type V3Request,
  type V3Seat,
} from "@/domain/sanatorium/package-assign-v3-plan";
import { resolveDailyDistinctCap } from "@/domain/sanatorium/daily-package-cap";
import { isPoolOrAliasCode } from "@/domain/sanatorium/program-block-catalog";
import { normalizeRhythmGroup, parseBathDayModes, resolveBathBlock } from "@/domain/planning/bath-calendar";
import { parsePaidPlacementMode } from "@/domain/sanatorium/paid-placement-mode";
import { listClinicDays } from "@/domain/planning/clinic-day";
import { SANATORIUM_DEFAULT_SETTINGS } from "@/domain/settings/scheduling-settings";
import { prisma } from "@/lib/prisma";
import { bakuDateKey, bakuHourMinute, bakuTimeLabel, parseBakuDateTime, todayBakuYmd } from "@/lib/baku-day";
import { clampPackageAssignSeatingBudgetMs } from "@/domain/sanatorium/package-assign-seating-budget";
import { placeConfirmedWithinSeatingBudget } from "@/domain/sanatorium/package-assign-seating-pass";
import { withEpisodeWriteLock } from "@/lib/episode-write-lock";
import type { CabinScanBag } from "@/lib/treatment-planner.service";
import { recordClinicAudit } from "@/lib/satellite-audit";
import {
  clampSaxlaStartNotInPast,
  formatSaxlaHm,
  parseSaxlaHm,
  saxlaRememberAndSearchClock,
} from "@/domain/planning/saxla-start-hm";
import {
  collectMissDaysByProcedure,
  copyMissDays,
  seatLinesFromCreated,
  unplacedPackageLines,
  type UnplacedPackageLine,
} from "@/domain/sanatorium/package-assign-seat-settle";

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

const BLOCK_KIND_LABEL: Record<"az" | "ru" | "en", Record<string, string>> = {
  az: {
    PHYSIO: "Fizioterapiya",
    BATH: "Vanna",
    PARAFFIN: "Parafin",
    LAB: "Laboratoriya",
    EXAM: "Müayinə",
    CUSTOM: "Digər",
  },
  ru: {
    PHYSIO: "Физиотерапия",
    BATH: "Ванна",
    PARAFFIN: "Парафин",
    LAB: "Лаборатория",
    EXAM: "Осмотр",
    CUSTOM: "Другое",
  },
  en: {
    PHYSIO: "Physiotherapy",
    BATH: "Bath",
    PARAFFIN: "Paraffin",
    LAB: "Laboratory",
    EXAM: "Exam",
    CUSTOM: "Other",
  },
};

export type V3Quota = { code: string; name: string; used: number; limit: number };
export type V3Cabin = { id: string; code: string; name: string };
export type V3Staff = { id: string; fullName: string };
export type V3Zone = { id: string; code: string; title: string };

export type V3Board = V3PlanInput & {
  organizationId: string;
  patientRefId: string;
  quotas: V3Quota[];
  cabins: V3Cabin[];
  staff: V3Staff[];
  zones: V3Zone[];
  seatingBudgetMs: number;
};

function addDays(ymd: string, days: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const date = new Date(Date.UTC(y, (m ?? 1) - 1, d ?? 1));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function uiLocale(locale: string | undefined): "az" | "ru" | "en" {
  const code = (locale ?? "az").toLowerCase().slice(0, 2);
  if (code === "ru" || code === "en") return code;
  return "az";
}

export function blockKindLabel(locale: string | undefined, kind: string | null | undefined): string {
  const key = (kind ?? "CUSTOM").trim().toUpperCase() || "CUSTOM";
  const table = BLOCK_KIND_LABEL[uiLocale(locale)];
  return table[key] ?? table.CUSTOM ?? key;
}

/** Offered start times for one working day. Lunch is skipped. Slot comes from clinic settings. */
export function clinicWorkWindows(input: {
  dayStartHour?: number | null;
  dayEndHour?: number | null;
  lunchStartHour?: number | null;
  lunchEndHour?: number | null;
  slotMinutes?: number | null;
}): string[] {
  const startHour = finiteHour(input.dayStartHour, SANATORIUM_DEFAULT_SETTINGS.dayStartHour);
  const endHour = finiteHour(input.dayEndHour, SANATORIUM_DEFAULT_SETTINGS.dayEndHour);
  const lunchStart = finiteHour(input.lunchStartHour, SANATORIUM_DEFAULT_SETTINGS.lunchStartHour);
  const lunchEnd = finiteHour(input.lunchEndHour, SANATORIUM_DEFAULT_SETTINGS.lunchEndHour);
  const slot = Math.min(60, Math.max(5, Math.floor(Number(input.slotMinutes) || SANATORIUM_DEFAULT_SETTINGS.schedulingSlotMinutes)));
  const start = startHour * 60;
  const end = Math.max(start + slot, endHour * 60);
  const lunchFrom = lunchStart * 60;
  const lunchTo = lunchEnd * 60;
  const out: string[] = [];
  for (let minute = start; minute < end; minute += slot) {
    if (lunchTo > lunchFrom && minute >= lunchFrom && minute < lunchTo) continue;
    out.push(`${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`);
    if (out.length >= 96) break;
  }
  return out.length > 0 ? out : ["09:00"];
}

function finiteHour(value: number | null | undefined, fallback: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(24, Math.max(0, Math.floor(n)));
}

function money(value: unknown): number | null {
  if (value == null) return null;
  const n =
    typeof value === "object" && value && "toNumber" in value
      ? Number((value as { toNumber: () => number }).toNumber())
      : Number(value);
  return Number.isFinite(n) ? n : null;
}

/** Shared streak key. A non-empty rhythm group links every series in it; otherwise the series stands alone. fillsRestDays stays on its own series. */
function rhythmCohortKey(member: {
  seriesId: string;
  series: { rhythmGroup?: string | null; fillsRestDays?: boolean } | null;
}): string {
  if (member.series?.fillsRestDays) return member.seriesId;
  return normalizeRhythmGroup(member.series?.rhythmGroup) ?? member.seriesId;
}

function versionOf(seats: readonly V3Seat[]): string {
  const body = seats
    .map((seat) => `${seat.orderId}@${seat.ymd}T${seat.time}`)
    .sort()
    .join("|");
  return body || "empty";
}

function zoneTitle(
  row: { titleAz: string; titleRu: string; titleEn: string },
  locale: "az" | "ru" | "en",
): string {
  if (locale === "ru") return row.titleRu || row.titleAz || row.titleEn;
  if (locale === "en") return row.titleEn || row.titleAz || row.titleRu;
  return row.titleAz || row.titleRu || row.titleEn;
}

function dayCapOf(block: {
  blockQuotaMode?: string | null;
  dailyUseCap?: number | null;
  dailyDistinctCap?: number | null;
  kind?: string | null;
} | undefined): number {
  if (!block) return resolveDailyDistinctCap(null, null);
  if (block.blockQuotaMode === "DAILY_RATE" && block.dailyUseCap != null) {
    return resolveDailyDistinctCap(block.kind, block.dailyUseCap);
  }
  return resolveDailyDistinctCap(block.kind, block.dailyDistinctCap);
}

export async function loadAssignV3Board(
  episodeId: string,
  now = new Date(),
  locale = "az",
): Promise<V3Board> {
  const episode = await prisma.clinicalEpisode.findUnique({ where: { id: episodeId } });
  if (!episode) throw new PackageAssignV3Error("Episode not found", "NOT_FOUND", 404);
  const loc = uiLocale(locale);
  const [program, orders, tenant, contraindications] = await Promise.all([
    prisma.programInstance.findUnique({ where: { episodeId } }),
    prisma.procedureOrder.findMany({
      where: { clinicalEpisodeId: episodeId, status: { notIn: DEAD } },
      include: { sites: true },
    }),
    prisma.tenant.findFirst({ where: { organizationId: episode.organizationId } }),
    prisma.patientContraindication.findMany({ where: { episodeId }, select: { bodyPart: true } }),
  ]);
  const orderCodes = [...new Set(orders.map((order) => order.procedureCode))];
  const template = program?.templateId
    ? await prisma.programTemplate.findUnique({
        where: { id: program.templateId },
        include: {
          procedures: true,
          blockMembers: { select: { blockCode: true, procedureCode: true } },
        },
      })
    : null;
  const balances = program?.id
    ? await prisma.programProcedureBalance.findMany({ where: { instanceId: program.id } })
    : [];
  const [types, members, priceRows, cabins, staff, zones] = await Promise.all([
    prisma.procedureType.findMany({
      where: {
        organizationId: episode.organizationId,
        OR: [{ active: true }, ...(orderCodes.length ? [{ code: { in: orderCodes } }] : [])],
      },
    }),
    prisma.procedureDaySeriesMember.findMany({
      where: { organizationId: episode.organizationId },
      include: { series: true },
    }),
    prisma.procedureTypePrice.findMany({
      where: { organizationId: episode.organizationId },
      orderBy: { effectiveFrom: "desc" },
    }),
    prisma.resource.findMany({
      where: { organizationId: episode.organizationId, kind: "ROOM" },
      select: { id: true, code: true, name: true },
      orderBy: { code: "asc" },
    }),
    prisma.practitioner.findMany({
      where: { organizationId: episode.organizationId, active: true },
      select: { id: true, fullName: true },
      orderBy: { fullName: "asc" },
      take: 200,
    }),
    prisma.physioSite.findMany({
      where: { organizationId: episode.organizationId, active: true },
      select: { id: true, code: true, titleAz: true, titleRu: true, titleEn: true },
      orderBy: { sortOrder: "asc" },
    }),
  ]);
  const blockByProcedure = new Map<string, string>();
  for (const member of template?.blockMembers ?? []) {
    blockByProcedure.set(member.procedureCode, member.blockCode);
  }
  for (const line of balances) {
    if (!blockByProcedure.has(line.procedureCode)) blockByProcedure.set(line.procedureCode, line.procedureCode);
  }
  const templateByCode = new Map((template?.procedures ?? []).map((row) => [row.procedureCode, row]));
  const nameCodes = [
    ...types.map((type) => type.code),
    ...orderCodes,
    ...blockByProcedure.values(),
    ...balances.map((line) => line.procedureCode),
  ];
  const catalogNames = await loadCatalogDisplayNameMap(nameCodes, loc);
  const seriesByCode = new Map(members.map((member) => [member.procedureCode, member]));
  const priceByType = new Map<string, number>();
  for (const row of priceRows) {
    if (priceByType.has(row.procedureTypeId)) continue;
    const amount = money(row.amount);
    if (amount != null) priceByType.set(row.procedureTypeId, amount);
  }
  const cabinName = new Map(cabins.map((row) => [row.id, row.name || row.code]));
  const modes = parseBathDayModes(tenant?.bathDayModesJson);
  const defaultMode = tenant?.defaultBathMode?.trim() || SANATORIUM_DEFAULT_SETTINGS.defaultBathMode;
  const blocked = contraindications.map((row) => row.bodyPart.toUpperCase());
  const packageCodes = new Set<string>([
    ...blockByProcedure.keys(),
    ...balances.map((line) => line.procedureCode),
  ]);
  const catalog: V3CatalogRow[] = types.map((type) => {
    const blockCode = blockByProcedure.get(type.code) ?? (type.blockCategory?.trim().toUpperCase() || "CUSTOM");
    const block = templateByCode.get(blockCode);
    const kind = block?.kind ?? type.blockCategory ?? blockCode;
    const titled = catalogNames.get(blockCode)?.trim();
    const blockName = titled && titled.toUpperCase() !== blockCode ? titled : blockKindLabel(loc, kind);
    const member = seriesByCode.get(type.code);
    const rhythm = member
      ? resolveBathBlock(member.series?.modeCode?.trim() || defaultMode, modes)
      : null;
    return {
      code: type.code,
      name: catalogNames.get(type.code)?.trim() || type.name,
      blockCode,
      blockName,
      blockOrder: block?.procedureOrder ?? block?.sortOrder ?? 0,
      inPackageMenu: packageCodes.has(type.code) && !isPoolOrAliasCode(type.code),
      allowPaidSameDayRepeat: type.allowPaidSameDayRepeat === true,
      dayCap: dayCapOf(block),
      seriesId: member ? rhythmCohortKey(member) : null,
      rhythm,
      blockedBodyParts: blocked,
      price: priceByType.get(type.id) ?? null,
    };
  });
  const typeByCode = new Map(types.map((type) => [type.code, type]));
  const seats: V3Seat[] = orders.map((order) => {
    const type = typeByCode.get(order.procedureCode);
    const member = seriesByCode.get(order.procedureCode);
    return {
      orderId: order.id,
      procedureCode: order.procedureCode,
      procedureName: catalogNames.get(order.procedureCode)?.trim() || order.procedureName,
      ymd: bakuDateKey(order.scheduledAt),
      time: bakuTimeLabel(order.scheduledAt),
      cabin: order.resourceId ? cabinName.get(order.resourceId) ?? order.resourceId : "",
      cabinId: order.resourceId ?? "",
      staff: order.preferredPractitionerId ?? "",
      staffId: order.preferredPractitionerId ?? "",
      inPackage: order.inPackage,
      paid: order.paidAt != null,
      started: order.status === "CHECKED_IN" || order.status === "COMPLETED" || order.checkedInAt != null,
      blockCode: blockByProcedure.get(order.procedureCode) ?? type?.blockCategory ?? "CUSTOM",
      seriesId: member ? rhythmCohortKey(member) : null,
      bodyPart: order.bodyPart,
      siteIds: (order.sites ?? []).map((site) => site.siteId),
      note: order.note ?? null,
    };
  });
  const start = program ? bakuDateKey(program.startsOn) : todayBakuYmd(now);
  const end = program ? bakuDateKey(program.endsOn) : addDays(start, 7);
  const closedWeekdays = new Set(tenant?.closedWeekdays ?? SANATORIUM_DEFAULT_SETTINGS.closedWeekdays);
  const clinicCalendar = await listClinicDays(start, addDays(end, 1));
  const workingByYmd = new Map(clinicCalendar.map((day) => [day.ymd, day.working]));
  const days: V3PlanInput["days"] = [];
  for (let ymd = start; ymd <= end; ymd = addDays(ymd, 1)) {
    const weekday = new Date(`${ymd}T12:00:00Z`).getUTCDay();
    const calendarClosed = workingByYmd.has(ymd) ? !workingByYmd.get(ymd) : closedWeekdays.has(weekday);
    days.push({ ymd, closed: calendarClosed, checkout: ymd === end });
  }
  const { resolvePackageStart, rememberedSaxlaStartHm } = await import(
    "@/domain/sanatorium/package-assign.service"
  );
  const [priorHm, searchStart] = await Promise.all([
    rememberedSaxlaStartHm(episodeId),
    resolvePackageStart(episodeId, null),
  ]);
  const searchHm = bakuHourMinute(searchStart) as { hour: number; minute: number };
  const rememberedHm = priorHm ?? searchHm;
  const searchStartHm = formatSaxlaHm(searchHm);
  const rememberedStartHm = formatSaxlaHm(rememberedHm);
  const seatingBudgetMs = clampPackageAssignSeatingBudgetMs(tenant?.packageAssignSeatingBudgetMs);
  const quotas: V3Quota[] = balances.map((line) => ({
    code: line.procedureCode,
    name: catalogNames.get(line.procedureCode)?.trim() || templateByCode.get(line.procedureCode)?.procedureName || blockKindLabel(loc, templateByCode.get(line.procedureCode)?.kind),
    used: line.quotaUsed,
    limit: line.quotaTotal,
  }));
  return {
    todayYmd: todayBakuYmd(now),
    version: versionOf(seats),
    days,
    seats,
    catalog,
    paidPlacementMode: parsePaidPlacementMode(tenant?.paidPlacementMode),
    windows: clinicWorkWindows({
      dayStartHour: tenant?.dayStartHour,
      dayEndHour: tenant?.dayEndHour,
      lunchStartHour: tenant?.lunchStartHour,
      lunchEndHour: tenant?.lunchEndHour,
      slotMinutes: tenant?.schedulingSlotMinutes,
    }),
    searchStartHm,
    rememberedStartHm,
    seatingBudgetMs,
    organizationId: episode.organizationId,
    patientRefId: episode.patientRefId ?? "",
    quotas,
    cabins,
    staff,
    zones: zones.map((row) => ({ id: row.id, code: row.code, title: zoneTitle(row, loc) })),
  };
}

function present(board: V3Board, plan: V3Plan) {
  return {
    ...plan,
    todayYmd: board.todayYmd,
    days: board.days,
    windows: board.windows,
    searchStartHm: board.searchStartHm,
    rememberedStartHm: board.rememberedStartHm,
    seatingBudgetMs: board.seatingBudgetMs,
    catalog: board.catalog,
    paidPlacementMode: board.paidPlacementMode,
    quotas: board.quotas,
    cabins: board.cabins,
    staff: board.staff,
    zones: board.zones,
  };
}

export async function previewPackageAssignV3(
  episodeId: string,
  request: V3Request,
  now = new Date(),
  locale = "az",
) {
  const board = await loadAssignV3Board(episodeId, now, locale);
  if (request.baseVersion && request.baseVersion !== board.version) {
    throw new PackageAssignV3Error("Board is stale", "STALE_BOARD", 409, board);
  }
  const planInput = v3PlanInputWithRequestStart(board, request, now);
  return present(board, planAssignV3(planInput, request));
}

export async function rescheduleOptionsV3(episodeId: string, orderId: string, now = new Date(), locale = "az") {
  const board = await loadAssignV3Board(episodeId, now, locale);
  const slots = legalMoveTargets(board, orderId);
  const reasons: Array<{ ymd: string; reason: string }> = [];
  for (const day of board.days) {
    if (day.ymd < board.todayYmd || slots.some((slot) => slot.ymd === day.ymd)) continue;
    const probe = planAssignV3(board, { moves: [{ orderId, toYmd: day.ymd, time: board.windows[0] ?? "09:00" }] });
    const kept = probe.keptOld.find((row) => row.orderId === orderId);
    if (kept) reasons.push({ ymd: day.ymd, reason: kept.reason });
  }
  return { version: board.version, slots, reasons, windows: board.windows };
}

function choiceForPlace(request: V3Request, procedureCode: string, ymd: string, time: string) {
  return (request.cellAdds ?? []).find(
    (row) => row.procedureCode === procedureCode && row.ymd === ymd && (!row.time || row.time === time),
  );
}

export async function commitPackageAssignV3(
  episodeId: string,
  request: V3Request,
  actorUserId: string,
  now = new Date(),
  locale = "az",
) {
  return withEpisodeWriteLock(episodeId, async () => {
    const board = await loadAssignV3Board(episodeId, now, locale);
    if (request.baseVersion && request.baseVersion !== board.version) {
      throw new PackageAssignV3Error("Board is stale", "STALE_BOARD", 409, board);
    }
    const planInput = v3PlanInputWithRequestStart(board, request, now);
    const plan = present(board, planAssignV3(planInput, request));
    const createdIds: string[] = [];
    await prisma.$transaction(async (tx) => {
      for (const orderId of plan.cancelled) {
        if (orderId.startsWith("new:")) continue;
        await tx.procedureOrder.update({
          where: { id: orderId },
          data: { status: "CANCELLED", cancelledAt: now, cancelReason: "v3_stepper" },
        });
      }
      for (const move of plan.moved) {
        const asked = (request.moves ?? []).find((row) => row.orderId === move.orderId);
        const when = parseBakuDateTime(move.ymd, `${move.time}:00`);
        await tx.procedureOrder.update({
          where: { id: move.orderId },
          data: {
            scheduledAt: when,
            manuallyAdjusted: true,
            ...(asked?.cabinId ? { resourceId: asked.cabinId } : {}),
            ...(asked?.staffId ? { preferredPractitionerId: asked.staffId } : {}),
          },
        });
      }
      for (const place of plan.placed) {
        if (!place.orderId.startsWith("new:")) continue;
        const choice = choiceForPlace(request, place.procedureCode, place.ymd, place.time);
        const when = parseBakuDateTime(place.ymd, `${place.time}:00`);
        const price = board.catalog.find((row) => row.code === place.procedureCode)?.price;
        const created = await tx.procedureOrder.create({
          data: {
            organizationId: board.organizationId,
            patientRefId: board.patientRefId,
            clinicalEpisodeId: episodeId,
            procedureCode: place.procedureCode,
            procedureName:
              board.catalog.find((row) => row.code === place.procedureCode)?.name ?? place.procedureCode,
            scheduledAt: when,
            status: "PROPOSED",
            inPackage: place.inPackage,
            amountNet: new Prisma.Decimal(!place.inPackage && price != null ? price : 0),
            ...(choice?.cabinId ? { resourceId: choice.cabinId } : {}),
            ...(choice?.staffId ? { preferredPractitionerId: choice.staffId } : {}),
          },
          select: { id: true },
        });
        createdIds.push(created.id);
      }
      for (const edit of request.seatEdits ?? []) {
        if (edit.orderId.startsWith("new:")) continue;
        if (plan.cancelled.includes(edit.orderId)) continue;
        const data = {
          ...(edit.cabinId ? { resourceId: edit.cabinId } : {}),
          ...(edit.staffId ? { preferredPractitionerId: edit.staffId } : {}),
        };
        if (Object.keys(data).length === 0) continue;
        await tx.procedureOrder.update({ where: { id: edit.orderId }, data });
      }
    });

    const { resolvePackageStart, rememberedSaxlaStartHm } = await import(
      "@/domain/sanatorium/package-assign.service"
    );
    const priorHm = await rememberedSaxlaStartHm(episodeId);
    let rawExplicit: Date | null = null;
    let chosenHm = null as ReturnType<typeof parseSaxlaHm>;
    if (request.startOn && request.startHm) {
      chosenHm = parseSaxlaHm(request.startHm);
      if (chosenHm) {
        rawExplicit = parseBakuDateTime(request.startOn, formatSaxlaHm(chosenHm));
      }
    }
    const explicitStart = rawExplicit ? clampSaxlaStartNotInPast(rawExplicit, now) : null;
    const startAt =
      explicitStart ?? (await resolvePackageStart(episodeId, null));
    const clocks = saxlaRememberAndSearchClock({
      rawExplicit,
      chosenHm,
      priorHm,
      startAt,
    });

    let seatingContinued = false;
    const seatingBudgetMs = board.seatingBudgetMs;
    const saveDeadlineMs = Date.now() + seatingBudgetMs;
    const idsToSeat = [
      ...new Set([...createdIds, ...(request.seatOrderIds ?? [])].filter((id) => id && !id.startsWith("new:"))),
    ];
    let seatMisses: Array<{
      ymd: string;
      procedureCode: string;
      procedureName: string;
      reason: string;
      staffName?: string;
      hitAttemptCap?: boolean;
    }> = [];
    let unplaced: UnplacedPackageLine[] = [];
    let seatOrderIds: string[] = [];
    let placedLaterWarnings: import("@/lib/placed-later-warnings").PlacedLaterWarning[] | undefined;
    if (idsToSeat.length > 0) {
      const { assertPackageAssignStart } = await import("@/domain/sanatorium/assign-line-guard");
      if (createdIds.length > 0) await assertPackageAssignStart(episodeId, startAt);
      const cabinBag: CabinScanBag = {
        deadlineMs: saveDeadlineMs,
        seatingBudgetMs,
        courseSearchHm: clocks.rememberedHm,
        courseStartYmd: bakuDateKey(startAt),
      };
      const episode = await prisma.clinicalEpisode.findUnique({
        where: { id: episodeId },
        include: { programInstance: true },
      });
      const placement = await placeConfirmedWithinSeatingBudget(idsToSeat, {
        confirmedByUserId: actorUserId,
        startAt,
        cabinBag,
        scheduleBefore: episode?.programInstance?.endsOn ?? undefined,
      });
      seatingContinued = placement.seatingContinued;
      if (placement.placedLaterWarnings?.length) {
        placedLaterWarnings = placement.placedLaterWarnings;
      }
      const placedSet = new Set(placement.placedIds);
      seatOrderIds = idsToSeat.filter((id) => !placedSet.has(id));
      const nameByCode = new Map(board.catalog.map((row) => [row.code, row.name]));
      const newPlaced = plan.placed.filter((row) => row.orderId.startsWith("new:"));
      const seatLines = seatLinesFromCreated(
        newPlaced.map((row) => ({
          procedureCode: row.procedureCode,
          qty: 1,
          quotaCode: row.procedureCode,
        })),
        createdIds,
        nameByCode,
      );
      const daysByProcedure = collectMissDaysByProcedure(placement.failures);
      unplaced = unplacedPackageLines({
        lines: seatLines,
        savedIds: placedSet,
        fallbackReason: "no_slot",
        daysByProcedure,
      });
      seatMisses = placement.failures.map((row) => ({
        ymd: row.ymd ?? "",
        procedureCode: row.procedureCode,
        procedureName: row.procedureName,
        reason: row.reason,
        staffName: row.staffName,
        ...(row.hitAttemptCap ? { hitAttemptCap: true } : {}),
        ...copyMissDays(row),
      }));
    }

    const auditRemembered = clocks.rememberedStartHm;
    const auditSearch = clocks.searchStartHm;
    const rememberedHour = Number.parseInt(auditRemembered.slice(0, 2), 10);
    const rememberedMinute = auditRemembered.endsWith(":30") ? 30 : 0;
    const searchHour = Number.parseInt(auditSearch.slice(0, 2), 10);
    const searchMinute = auditSearch.endsWith(":30") ? 30 : 0;
    await recordClinicAudit({ userId: actorUserId }, "ClinicalEpisode", episodeId, "package_assign", {
      placed: plan.placed.map((row) => ({ ...row })),
      cancelled: plan.cancelled,
      misses: plan.misses,
      asks: plan.asks,
      actionSources: plan.placed.map((row) => row.actionSource),
      startHour: Number.isFinite(rememberedHour) ? rememberedHour : null,
      startMinute: rememberedMinute,
      startHm: auditRemembered,
      searchHour: Number.isFinite(searchHour) ? searchHour : null,
      searchHm: auditSearch,
      ...(placedLaterWarnings?.length ? { placedLaterWarnings } : {}),
    });
    return {
      ...plan,
      seatingContinued,
      seatingBudgetMs,
      ...(seatMisses.length > 0 ? { seatMisses } : {}),
      ...(unplaced.length > 0 ? { unplaced } : {}),
      ...(seatOrderIds.length > 0 ? { seatOrderIds } : {}),
      ...(placedLaterWarnings?.length ? { placedLaterWarnings } : {}),
    };
  });
}
