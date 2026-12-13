export const BONUS_CATEGORIES = [
  "consult",
  "physio",
  "massage",
  "lab",
  "func",
  "lfk",
  "cosmo",
  "other",
] as const;

export type BonusCategory = (typeof BONUS_CATEGORIES)[number];

export const BONUS_BLOCK_NAME_KEYS = ["doctors", "lab", "diagnostics"] as const;

export type BonusBlockNameKey = (typeof BONUS_BLOCK_NAME_KEYS)[number];

export type BonusShare = { refer: number; perform: number };

export type BonusRateTable = Record<BonusCategory, BonusShare>;

/** Admin-defined group on the bonus sheet. Names are data; nameKey is only the migrated label. */
export type BonusBlock = {
  id: string;
  name: string;
  nameKey: BonusBlockNameKey | null;
  /**
   * When set, a completed line in this category with no executor is performed by
   * the single member of this block, or by the prescriber when they sit in the block.
   * Migrated lab → "lab", ultrasound/functional → "func". New blocks leave this null.
   */
  performCategory: BonusCategory | null;
  memberIds: string[];
};

export type BonusSchedule = {
  vatPercent: number;
  profitTaxPercent: number;
  fundPercent: number;
  /** Derived from the lab perform block. Kept so older readers still see the saved doctor. */
  labPractitionerId: string | null;
  /** Derived from the functional/diagnostics perform block. */
  usPractitionerId: string | null;
  /** practitionerId -> 0..100. Missing means 100. */
  coefficients: Record<string, number>;
  /** Union of block members. Empty means nobody, not every doctor. */
  memberIds: string[];
  blocks: BonusBlock[];
  walkIn: BonusRateTable;
  inHouse: BonusRateTable;
};

function share(refer: number, perform: number): BonusShare {
  return { refer, perform };
}

function table(rows: number[][]): BonusRateTable {
  const out = {} as BonusRateTable;
  BONUS_CATEGORIES.forEach((key, i) => {
    const row = rows[i] ?? [0, 0];
    out[key] = share(row[0] ?? 0, row[1] ?? 0);
  });
  return out;
}

function emptyBlocks(): BonusBlock[] {
  return [
    {
      id: "legacy-doctors",
      name: "",
      nameKey: "doctors",
      performCategory: null,
      memberIds: [],
    },
    {
      id: "legacy-lab",
      name: "",
      nameKey: "lab",
      performCategory: "lab",
      memberIds: [],
    },
    {
      id: "legacy-diagnostics",
      name: "",
      nameKey: "diagnostics",
      performCategory: "func",
      memberIds: [],
    },
  ];
}

/** Default sheet: referrer / performer percents of the post-tax base. */
export const NAFTA_BONUS_SCHEDULE: BonusSchedule = {
  vatPercent: 18,
  profitTaxPercent: 20,
  fundPercent: 5,
  labPractitionerId: null,
  usPractitionerId: null,
  coefficients: {},
  memberIds: [],
  blocks: emptyBlocks(),
  walkIn: table([
    [15, 35],
    [25, 10],
    [10, 25],
    [20, 5],
    [10, 15],
    [25, 25],
    [10, 40],
    [0, 0],
  ]),
  inHouse: table([
    [0, 0],
    [10, 5],
    [5, 10],
    [10, 15],
    [10, 15],
    [0, 0],
    [10, 40],
    [0, 0],
  ]),
};

export function netFactor(schedule: BonusSchedule): number {
  const left = 100 - schedule.vatPercent - schedule.profitTaxPercent;
  return Math.max(0, left) / 100;
}

function cleanId(value: unknown): string {
  return String(value ?? "").trim();
}

function uniqueIds(values: unknown[]): string[] {
  const out: string[] = [];
  for (const value of values) {
    const id = cleanId(value);
    if (!id || out.includes(id)) continue;
    out.push(id);
  }
  return out;
}

function asNameKey(value: unknown): BonusBlockNameKey | null {
  return BONUS_BLOCK_NAME_KEYS.includes(value as BonusBlockNameKey)
    ? (value as BonusBlockNameKey)
    : null;
}

function asCategory(value: unknown): BonusCategory | null {
  return BONUS_CATEGORIES.includes(value as BonusCategory) ? (value as BonusCategory) : null;
}

function parseBlock(raw: unknown, index: number): BonusBlock | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Partial<BonusBlock>;
  const id = cleanId(row.id) || `block-${index + 1}`;
  return {
    id,
    name: typeof row.name === "string" ? row.name.slice(0, 120) : "",
    nameKey: asNameKey(row.nameKey),
    performCategory: asCategory(row.performCategory),
    memberIds: uniqueIds(Array.isArray(row.memberIds) ? row.memberIds : []),
  };
}

function migrateBlocks(input: {
  memberIds: string[];
  labPractitionerId: string | null;
  usPractitionerId: string | null;
}): BonusBlock[] {
  const lab = input.labPractitionerId;
  const us = input.usPractitionerId;
  const specialist = new Set([lab, us].filter((id): id is string => Boolean(id)));
  const doctors = input.memberIds.filter((id) => !specialist.has(id));
  const blocks = emptyBlocks();
  blocks[0]!.memberIds = doctors;
  if (lab) blocks[1]!.memberIds = [lab];
  if (us) blocks[2]!.memberIds = [us];
  return blocks;
}

function performerFromBlock(
  block: BonusBlock | undefined,
  previous: string | null,
): string | null {
  if (!block || block.memberIds.length === 0) return null;
  if (previous && block.memberIds.includes(previous)) return previous;
  if (block.memberIds.length === 1) return block.memberIds[0] ?? null;
  return null;
}

function placeStrayMembers(blocks: BonusBlock[], memberIds: string[]): BonusBlock[] {
  const known = new Set(blocks.flatMap((block) => block.memberIds));
  const stray = memberIds.filter((id) => !known.has(id));
  if (stray.length === 0) return blocks;
  const next = blocks.map((block) => ({ ...block, memberIds: [...block.memberIds] }));
  const doctors = next.find((block) => block.nameKey === "doctors") ?? next[0];
  if (doctors) doctors.memberIds = uniqueIds([...doctors.memberIds, ...stray]);
  else {
    next.unshift({
      id: "legacy-doctors",
      name: "",
      nameKey: "doctors",
      performCategory: null,
      memberIds: stray,
    });
  }
  return next;
}

/** Union of block members, and the legacy single lab / functional performers. */
export function syncScheduleRoster(schedule: BonusSchedule): BonusSchedule {
  const blocks = schedule.blocks.map((block) => ({
    ...block,
    memberIds: uniqueIds(block.memberIds),
  }));
  const memberIds = uniqueIds(blocks.flatMap((block) => block.memberIds));
  const labBlock = blocks.find((block) => block.performCategory === "lab");
  const funcBlock = blocks.find((block) => block.performCategory === "func");
  return {
    ...schedule,
    blocks,
    memberIds,
    labPractitionerId: performerFromBlock(labBlock, schedule.labPractitionerId),
    usPractitionerId: performerFromBlock(funcBlock, schedule.usPractitionerId),
  };
}

export function normalizeSchedule(raw: unknown): BonusSchedule {
  const base = structuredClone(NAFTA_BONUS_SCHEDULE);
  if (!raw || typeof raw !== "object") return syncScheduleRoster(base);
  const row = raw as Partial<BonusSchedule> & { blocks?: unknown };
  if (typeof row.vatPercent === "number") base.vatPercent = row.vatPercent;
  if (typeof row.profitTaxPercent === "number") base.profitTaxPercent = row.profitTaxPercent;
  if (typeof row.fundPercent === "number") base.fundPercent = row.fundPercent;
  base.labPractitionerId = cleanId(row.labPractitionerId) || null;
  base.usPractitionerId = cleanId(row.usPractitionerId) || null;
  if (row.coefficients && typeof row.coefficients === "object") {
    base.coefficients = row.coefficients;
  }
  if (Array.isArray(row.memberIds)) {
    base.memberIds = uniqueIds(row.memberIds);
  }
  for (const group of ["walkIn", "inHouse"] as const) {
    const incoming = row[group];
    if (!incoming) continue;
    for (const key of BONUS_CATEGORIES) {
      const cell = incoming[key];
      if (!cell) continue;
      base[group][key] = {
        refer: Number(cell.refer) || 0,
        perform: Number(cell.perform) || 0,
      };
    }
  }
  const parsed = Array.isArray(row.blocks)
    ? row.blocks
        .map((block, index) => parseBlock(block, index))
        .filter((block): block is BonusBlock => block != null)
    : [];
  const migrated =
    parsed.length > 0
      ? parsed
      : migrateBlocks({
          memberIds: base.memberIds,
          labPractitionerId: base.labPractitionerId,
          usPractitionerId: base.usPractitionerId,
        });
  base.blocks = parsed.length > 0 ? placeStrayMembers(migrated, base.memberIds) : migrated;
  return syncScheduleRoster(base);
}

/**
 * Who receives the performer share.
 * An order executor wins. Otherwise a block tagged with this category:
 * the prescriber when they are in that block, or the only member (migrated lab / US doctor).
 * Consult, lab, functional, and other fall back to the prescriber so the column is not dropped.
 */
export function resolvePerformer(input: {
  schedule: BonusSchedule;
  allowedIds: Set<string>;
  category: BonusCategory;
  orderPerformerId?: string | null;
  prescriberId?: string | null;
}): string | null {
  const allowed = input.allowedIds;
  const executor = cleanId(input.orderPerformerId);
  if (executor && allowed.has(executor)) return executor;
  const block = input.schedule.blocks.find((row) => row.performCategory === input.category);
  const prescriber = cleanId(input.prescriberId);
  if (block) {
    if (prescriber && block.memberIds.includes(prescriber) && allowed.has(prescriber)) {
      return prescriber;
    }
    const members = block.memberIds.filter((id) => allowed.has(id));
    if (members.length === 1) return members[0] ?? null;
  }
  if (
    prescriber &&
    allowed.has(prescriber) &&
    (input.category === "lab" ||
      input.category === "func" ||
      input.category === "consult" ||
      input.category === "other")
  ) {
    return prescriber;
  }
  return null;
}
