import { prisma } from "@/lib/prisma";
import { requireRequestTenant } from "@/lib/request-tenant";
import { bakuDayBounds } from "@/lib/baku-day";
import {
  BONUS_CATEGORIES,
  type BonusCategory,
  type BonusSchedule,
  netFactor,
  normalizeSchedule,
  resolvePerformer,
} from "@/domain/reports/bonus-schedule";
import { visitEarnsDoctorBonus } from "@/domain/visit/paid-visit-entitlement";

export async function loadBonusSchedule(): Promise<BonusSchedule> {
  const tenant = await requireRequestTenant();
  if (!tenant?.bonusScheduleJson) return normalizeSchedule(null);
  try {
    return normalizeSchedule(JSON.parse(tenant.bonusScheduleJson));
  } catch {
    return normalizeSchedule(null);
  }
}

export async function saveBonusSchedule(schedule: BonusSchedule): Promise<void> {
  const tenant = await requireRequestTenant();
  if (!tenant) return;
  await prisma.tenant.update({
    where: { id: tenant.id },
    data: { bonusScheduleJson: JSON.stringify(normalizeSchedule(schedule)) },
  });
}

export type BonusCategoryHint = {
  department?: string | null;
  modalityKind?: string | null;
  catalogKind?: string | null;
  extraText?: string | null;
};

const LFK_RE =
  /lfk|kinezio|kinesio|кинезио|müalicəvi|mualicevi|лечебн|bədən tərbi|beden terbi|fizkultur|физкультур/;
const COSMO_RE =
  /kosmet|kosmeto|космет|biorevital|биоревит|botoks|botox|ботокс|dolğu|dolgu|филлер|filler|mezoter|мезотер|pilinq|peeling|пилинг|\bprp\b/;
const FUNC_RE =
  /ekg|ecg|экг|echo|eko\b|exo\b|usg|usm|ultras|ультраз|узи|dopler|doppler|holter|холтер|funksional|функционал/;
const CONSULT_RE = /konsult|consult|приём|прием|qəbul|qebul|müayinə|muayine|vizit|visit/;
const BATH_RE = /vanna|ванна|vanası|vannası|parafin|парафин|hidromasaj|гидромассаж/;
const PHYSIO_RE =
  /fizioterap|fizyo|physio|физио|ozon|озон|inqalyas|inhal|hidroqalvan|гидрогальван|amplipuls|амплипульс|lazer|лазер|maqnit|магнит|elektro|электро|ultrafono|ультрафоно|vakuum|вакуум|darsonval|дарсонвал|solyuks|солюкс|infraqirmizi|инфракрас|speleo|спелео|induktiv|индуктив|fonoforez|фонофорез/;
const MASSAGE_RE = /massaj|masaj|massage|массаж/;
const LAB_RE = /lab|laboratuar|лаборатор|analiz|cbc|urine|biochem|serolog/;

/**
 * Map a rendered service onto a bonus column.
 * Catalog department, modality, and kind win over the name when they are unambiguous.
 * Anything still unknown is "other" so a paid extra is never dropped from the sheet.
 */
export function categoryOfProcedure(
  code: string,
  name: string,
  hint?: BonusCategoryHint,
): BonusCategory {
  const department = (hint?.department ?? "").trim().toLowerCase();
  const modality = (hint?.modalityKind ?? "").trim().toLowerCase();
  const kind = (hint?.catalogKind ?? "").trim().toUpperCase();
  const hay = `${code} ${name} ${hint?.extraText ?? ""} ${department}`.toLowerCase();

  if (modality === "lab" || kind === "LAB" || /laboratuar|лаборатор/.test(department)) return "lab";
  if (
    modality === "imaging" ||
    modality === "functional" ||
    modality === "endoscopy" ||
    department === "usm" ||
    FUNC_RE.test(hay)
  ) {
    return "func";
  }
  if (kind === "DIAGNOSTIC") return "func";
  if (kind === "VISIT" || /həkim qəbulu|hekim qebulu|врачебн/.test(department)) return "consult";
  if (/kosmetolog|косметолог/.test(department) || COSMO_RE.test(hay)) return "cosmo";
  if (LFK_RE.test(hay)) return "lfk";
  if (CONSULT_RE.test(hay)) return "consult";
  if (BATH_RE.test(hay) || PHYSIO_RE.test(hay)) return "physio";
  if (MASSAGE_RE.test(hay)) return "massage";
  if (LAB_RE.test(hay)) return "lab";
  return "other";
}

type StoredHint = BonusCategoryHint & { extraText?: string | null };

function mergeHints(rows: Array<StoredHint | undefined>): BonusCategoryHint {
  const extra: string[] = [];
  let department: string | null = null;
  let modalityKind: string | null = null;
  let catalogKind: string | null = null;
  for (const row of rows) {
    if (!row) continue;
    if (!department && row.department) department = row.department;
    if (!modalityKind && row.modalityKind) modalityKind = row.modalityKind;
    if (!catalogKind && row.catalogKind) catalogKind = row.catalogKind;
    if (row.extraText) extra.push(row.extraText);
  }
  return {
    department,
    modalityKind,
    catalogKind,
    extraText: extra.join(" "),
  };
}

async function loadCategoryHints(codes: string[]): Promise<Map<string, StoredHint>> {
  const unique = [...new Set(codes.map((code) => code.trim()).filter(Boolean))];
  const out = new Map<string, StoredHint>();
  if (unique.length === 0) return out;
  const [catalog, diagnostics] = await Promise.all([
    prisma.serviceCatalogCache.findMany({
      where: { code: { in: unique } },
      select: {
        code: true,
        department: true,
        kind: true,
        descriptionAz: true,
        descriptionRu: true,
        descriptionEn: true,
      },
    }),
    prisma.diagnosticService.findMany({
      where: { OR: [{ code: { in: unique } }, { serviceCode: { in: unique } }] },
      select: {
        code: true,
        serviceCode: true,
        modality: { select: { kind: true } },
      },
    }),
  ]);
  for (const row of catalog) {
    out.set(row.code, {
      department: row.department,
      catalogKind: row.kind,
      extraText: [row.descriptionAz, row.descriptionRu, row.descriptionEn].filter(Boolean).join(" "),
    });
  }
  for (const row of diagnostics) {
    const apply = (code: string) => {
      const prev = out.get(code) ?? {};
      out.set(code, {
        ...prev,
        modalityKind: row.modality?.kind ?? prev.modalityKind,
        catalogKind: prev.catalogKind ?? "DIAGNOSTIC",
      });
    };
    apply(row.code);
    if (row.serviceCode) apply(row.serviceCode);
  }
  return out;
}

export type TurnoverByCategory = Record<BonusCategory, number>;

export type BonusLine = {
  practitionerId: string;
  name: string;
  staffKind: string;
  /** Personal share coefficient from settings (100 = full rate). */
  coefficient: number;
  turnoverByCategory: TurnoverByCategory;
  turnover: number;
  bonus: number;
  /** Derived share of period payout — not an input rate. Kept for API compat. */
  shareOfTotal: number;
};

export type BonusMonth = {
  from: string;
  to: string;
  netPercent: number;
  lines: BonusLine[];
  /** Sum of COMPLETED-priced turnover before fund split (procedures + labs + visits). */
  completedTurnover: number;
  /** COMPLETED procedure extras amountNet in range (fulfillment-style / Yekun). */
  procedureCompletedExtraAzN: number;
  /** Procedure portion in bonus — paid extras only (aligned with procedureCompletedExtraAzN). */
  bonusProcedureTurnover: number;
  fundTurnover: number;
  fundBonus: number;
  fundShare: number;
  total: number;
};

export type BonusBucket = {
  turnover: number;
  bonus: number;
  byCategory: TurnoverByCategory;
};

export function emptyTurnoverByCategory(): TurnoverByCategory {
  return Object.fromEntries(BONUS_CATEGORIES.map((key) => [key, 0])) as TurnoverByCategory;
}

export function sumTurnoverByCategory(map: TurnoverByCategory): number {
  return BONUS_CATEGORIES.reduce((sum, key) => sum + (map[key] ?? 0), 0);
}

export function roundTurnoverByCategory(map: TurnoverByCategory): TurnoverByCategory {
  return Object.fromEntries(
    BONUS_CATEGORIES.map((key) => [key, round2(map[key] ?? 0)]),
  ) as TurnoverByCategory;
}

export function newBonusBucket(): BonusBucket {
  return { turnover: 0, bonus: 0, byCategory: emptyTurnoverByCategory() };
}

/** Pure credit used by compute + unit tests. */
export function creditBonusAmount(
  buckets: Map<string, BonusBucket>,
  allowedIds: Set<string>,
  id: string | null | undefined,
  turnover: number,
  bonus: number,
  category?: BonusCategory,
): void {
  if (!id || !allowedIds.has(id) || (bonus <= 0 && turnover <= 0)) return;
  const row = buckets.get(id) ?? newBonusBucket();
  row.turnover += turnover;
  row.bonus += bonus;
  if (category && turnover > 0) {
    row.byCategory[category] += turnover;
  }
  buckets.set(id, row);
}

export function creditBonusPair(
  buckets: Map<string, BonusBucket>,
  allowedIds: Set<string>,
  price: number,
  referId: string | null | undefined,
  referBonus: number,
  performId: string | null | undefined,
  performBonus: number,
  category: BonusCategory,
): void {
  const same = Boolean(referId && referId === performId);
  creditBonusAmount(buckets, allowedIds, referId, price, referBonus, category);
  creditBonusAmount(buckets, allowedIds, performId, same ? 0 : price, performBonus, category);
}

export async function computeBonusMonth(from: string, to: string): Promise<BonusMonth> {
  const schedule = await loadBonusSchedule();
  const rosterIds = [
    ...new Set(
      [
        ...schedule.memberIds,
        ...schedule.blocks.flatMap((block) => block.memberIds),
        schedule.labPractitionerId,
        schedule.usPractitionerId,
      ].filter((id): id is string => Boolean(id)),
    ),
  ];
  const factor = netFactor(schedule);
  const { start } = bakuDayBounds(from);
  const { end } = bakuDayBounds(to);

  const [procedures, labs, visits, people, procedureCompletedExtra] = await Promise.all([
    prisma.procedureOrder.findMany({
      where: {
        status: "COMPLETED",
        completedAt: { gte: start, lt: end },
        inPackage: false,
        amountNet: { gt: 0 },
      },
      select: {
        procedureCode: true,
        procedureName: true,
        amountNet: true,
        patientOrigin: true,
        prescribedByPractitionerId: true,
        preferredPractitionerId: true,
        allocations: { select: { practitionerId: true }, take: 4 },
      },
    }),
    prisma.labOrder.findMany({
      where: {
        status: { in: ["COMPLETED", "PUBLISHED", "RESULT_READY"] },
        completedAt: { gte: start, lt: end },
        inPackage: false,
        amountNet: { gt: 0 },
      },
      select: {
        testCode: true,
        amountNet: true,
        patientOrigin: true,
        prescribedByPractitionerId: true,
        items: {
          select: {
            serviceCode: true,
            diagnosticService: { select: { modality: { select: { kind: true, code: true } } } },
          },
        },
      },
    }),
    prisma.visit.findMany({
      where: {
        status: "COMPLETED",
        completedAt: { gte: start, lt: end },
        OR: [
          { amountNet: { gt: 0 } },
          { paidAt: { not: null } },
          { settledAt: { not: null } },
          { paymentReceiptRef: { not: null } },
        ],
      },
      select: {
        amountNet: true,
        paidAt: true,
        settledAt: true,
        paymentReceiptRef: true,
        patientOrigin: true,
        practitionerId: true,
        entitlementId: true,
        serviceLines: {
          select: { serviceCode: true, description: true, amount: true, inPackage: true },
        },
      },
    }),
    prisma.practitioner.findMany({
      where: { id: { in: rosterIds } },
      select: { id: true, fullName: true, staffKind: true },
    }),
    prisma.procedureOrder.aggregate({
      where: {
        status: "COMPLETED",
        completedAt: { gte: start, lt: end },
        inPackage: false,
        amountNet: { gt: 0 },
      },
      _sum: { amountNet: true },
    }),
  ]);

  const personById = new Map(people.map((row) => [row.id, row]));
  const allowedIds = new Set(personById.keys());
  const hints = await loadCategoryHints([
    ...procedures.map((row) => row.procedureCode),
    ...labs.flatMap((row) => [row.testCode, ...row.items.map((item) => item.serviceCode)]),
    ...visits.flatMap((row) => row.serviceLines.map((line) => line.serviceCode)),
  ]);

  const buckets = new Map<string, BonusBucket>();
  const coef = (id: string) => (schedule.coefficients[id] ?? 100) / 100;
  const ratesFor = (origin: string, category: BonusCategory) =>
    (origin === "WALK_IN" ? schedule.walkIn : schedule.inHouse)[category] ?? {
      refer: 0,
      perform: 0,
    };

  let allTurnover = 0;
  let poolTurnover = 0;
  let bonusProcedureTurnover = 0;

  for (const order of procedures) {
    const code = order.procedureCode;
    const hint = hints.get(code);
    const named = [order.procedureName, hint?.extraText].filter(Boolean).join(" ");
    const fromName = categoryOfProcedure(code, named, hint);
    const seated = personById.get(order.preferredPractitionerId ?? "");
    const category =
      fromName === "other" && seated?.staffKind === "MASSAGE" ? "massage" : fromName;
    const price = Number(order.amountNet);
    if (!(price > 0)) continue;
    allTurnover += price;
    bonusProcedureTurnover += price;
    if (category === "massage") poolTurnover += price;
    const rates = ratesFor(order.patientOrigin, category);
    const seatedId =
      order.preferredPractitionerId ??
      order.allocations.find((row) => row.practitionerId)?.practitionerId ??
      null;
    const performId = resolvePerformer({
      schedule,
      allowedIds,
      category,
      orderPerformerId: seatedId,
      prescriberId: order.prescribedByPractitionerId,
    });
    creditBonusPair(
      buckets,
      allowedIds,
      price,
      order.prescribedByPractitionerId,
      price * factor * (rates.refer / 100) * coef(order.prescribedByPractitionerId ?? ""),
      performId,
      price * factor * (rates.perform / 100) * coef(performId ?? ""),
      category,
    );
  }

  for (const lab of labs) {
    const price = Number(lab.amountNet);
    if (!(price > 0)) continue;
    allTurnover += price;
    const modality = lab.items
      .map((item) => item.diagnosticService?.modality)
      .find((row) => row?.kind);
    const codes = [lab.testCode, ...lab.items.map((item) => item.serviceCode)];
    const hint = mergeHints(codes.map((code) => hints.get(code)));
    if (modality?.kind) hint.modalityKind = modality.kind;
    const named = codes.join(" ");
    const category = categoryOfProcedure(named, named, hint);
    poolTurnover += price;
    const rates = ratesFor(lab.patientOrigin, category);
    const performId = resolvePerformer({
      schedule,
      allowedIds,
      category,
      prescriberId: lab.prescribedByPractitionerId,
    });
    creditBonusPair(
      buckets,
      allowedIds,
      price,
      lab.prescribedByPractitionerId,
      price * factor * (rates.refer / 100) * coef(lab.prescribedByPractitionerId ?? ""),
      performId,
      price * factor * (rates.perform / 100) * coef(performId ?? ""),
      category,
    );
  }

  for (const visit of visits) {
    if (!visitEarnsDoctorBonus(visit)) continue;
    const lines = visit.serviceLines.filter((line) => line.inPackage !== true);
    const hay = lines.map((line) => `${line.serviceCode} ${line.description}`).join(" ");
    const net = Number(visit.amountNet);
    const lineSum = lines.reduce((sum, line) => sum + (Number(line.amount) || 0), 0);
    const paidStamp = Boolean(visit.paidAt || visit.settledAt || visit.paymentReceiptRef);
    const price = net > 0 ? net : paidStamp ? lineSum : 0;
    if (!(price > 0)) continue;
    const hint = mergeHints(lines.map((line) => hints.get(line.serviceCode)));
    const category = categoryOfProcedure(hay, hay, hint);
    allTurnover += price;
    if (category === "massage" || category === "func" || category === "lab") poolTurnover += price;
    const rates = ratesFor(visit.patientOrigin, category);
    const performId = resolvePerformer({
      schedule,
      allowedIds,
      category,
      orderPerformerId: category === "func" || category === "lab" ? null : visit.practitionerId,
      prescriberId: visit.practitionerId,
    });
    if (performId) {
      creditBonusAmount(
        buckets,
        allowedIds,
        performId,
        price,
        price * factor * (rates.perform / 100) * coef(performId),
        category,
      );
    }
  }

  const fundTurnover = Math.max(0, allTurnover - poolTurnover);
  const fundBonus = round2(fundTurnover * factor * (schedule.fundPercent / 100));
  const peopleBonus = round2(
    rosterIds.reduce((sum, id) => sum + (buckets.get(id)?.bonus ?? 0), 0),
  );
  const total = round2(peopleBonus + fundBonus);
  const share = (bonus: number) => (total > 0 ? round2((bonus / total) * 100) : 0);
  const lines: BonusLine[] = rosterIds
    .map((id) => {
      const person = personById.get(id);
      if (!person) return null;
      const row = buckets.get(id) ?? newBonusBucket();
      const bonus = round2(row.bonus);
      const turnoverByCategory = roundTurnoverByCategory(row.byCategory);
      return {
        practitionerId: id,
        name: person.fullName,
        staffKind: String(person.staffKind),
        coefficient: schedule.coefficients[id] ?? 100,
        turnoverByCategory,
        turnover: round2(sumTurnoverByCategory(turnoverByCategory)),
        bonus,
        shareOfTotal: share(bonus),
      };
    })
    .filter((line): line is BonusLine => line != null)
    .sort((a, b) => a.name.localeCompare(b.name));
  return {
    from,
    to,
    netPercent: Math.round((100 - schedule.vatPercent - schedule.profitTaxPercent) * 100) / 100,
    lines,
    completedTurnover: round2(allTurnover),
    procedureCompletedExtraAzN: round2(Number(procedureCompletedExtra._sum.amountNet ?? 0)),
    bonusProcedureTurnover: round2(bonusProcedureTurnover),
    fundTurnover: round2(fundTurnover),
    fundBonus,
    fundShare: share(fundBonus),
    total,
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export async function loadBonusReportPractitioners(schedule: BonusSchedule) {
  return prisma.practitioner.findMany({
    where: {
      OR: [
        { active: true, cpEmploymentId: { not: null } },
        { id: { in: schedule.memberIds } },
        {
          id: {
            in: schedule.blocks.flatMap((block) => block.memberIds),
          },
        },
        ...(schedule.labPractitionerId ? [{ id: schedule.labPractitionerId }] : []),
        ...(schedule.usPractitionerId ? [{ id: schedule.usPractitionerId }] : []),
      ],
    },
    select: { id: true, fullName: true, staffKind: true },
    orderBy: { fullName: "asc" },
  });
}
