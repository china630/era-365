import { addBakuDays } from "@/lib/baku-day";

/** Future package or paid sessions a parameter edit may touch. Past and started rows stay. */
export const EDITABLE_SESSION_STATUSES = ["PROPOSED", "SCHEDULED"] as const;

export type EditableSessionStatus = (typeof EDITABLE_SESSION_STATUSES)[number];

export type SessionRegimeSnapshot = {
  bodyPart: string | null;
  siteApplyMode: string | null;
  siteIds: string[];
  physioFields: Record<string, unknown> | null;
  note: string | null;
};

export type ParamChangeNeighbor = {
  ymd: string;
  procedureCode: string;
  bodyPart: string | null;
  blockCategory: string | null;
};

const REASON_MIN = 7;

export function assertParamChangeReason(reason: string | null | undefined): string {
  const trimmed = reason?.trim() ?? "";
  if (trimmed.length < REASON_MIN) {
    const err = new Error("Parameter change reason must be at least 7 characters");
    (err as Error & { code: string; status: number }).code = "PARAMS_CHANGE_REASON_REQUIRED";
    (err as Error & { status: number }).status = 400;
    throw err;
  }
  return trimmed;
}

export function isEditableSession(input: {
  status: string;
  ymd: string;
  todayYmd: string;
  checkedInAt?: Date | null;
  completedAt?: Date | null;
}): boolean {
  if (input.checkedInAt || input.completedAt) return false;
  if (!EDITABLE_SESSION_STATUSES.includes(input.status as EditableSessionStatus)) return false;
  return input.ymd >= input.todayYmd;
}

/**
 * A parameter edit stays on the same clock and cabin.
 * Rotation (same code, same new body part on an adjacent day) or a bath-mode
 * change next to another bath keeps the old parameters.
 */
export function keptOldReason(input: {
  ymd: string;
  procedureCode: string;
  blockCategory: string | null;
  previous: SessionRegimeSnapshot;
  next: SessionRegimeSnapshot;
  neighbors: readonly ParamChangeNeighbor[];
}): "rotation_body_part" | "series_rhythm" | null {
  const nextPart = input.next.bodyPart?.trim().toUpperCase() || null;
  const prevPart = input.previous.bodyPart?.trim().toUpperCase() || null;
  if (nextPart && nextPart !== prevPart) {
    const adjacent = new Set([addBakuDays(input.ymd, -1), addBakuDays(input.ymd, 1)]);
    const rotated = input.neighbors.some(
      (row) =>
        row.procedureCode === input.procedureCode &&
        adjacent.has(row.ymd) &&
        (row.bodyPart?.trim().toUpperCase() || null) === nextPart,
    );
    if (rotated) return "rotation_body_part";
  }
  const prevBlock = dayBlockOf(input.previous.physioFields);
  const nextBlock = dayBlockOf(input.next.physioFields);
  if (
    input.blockCategory === "BATH" &&
    nextBlock !== prevBlock &&
    input.neighbors.some((row) => {
      if (row.blockCategory !== "BATH") return false;
      return row.ymd === addBakuDays(input.ymd, -1) || row.ymd === addBakuDays(input.ymd, 1);
    })
  ) {
    return "series_rhythm";
  }
  return null;
}

function dayBlockOf(fields: Record<string, unknown> | null): string | null {
  const raw = fields?.dayBlock;
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  return trimmed ? trimmed : null;
}

export type RegimeAuditOrder = {
  episodeId: string;
  procedureCode: string;
  regimeKey: string;
  siteCount: number;
  siteApplyMode: string | null;
  status: string;
};

/** Open courses whose same code is stored under two or more regimes. Read-only. */
export function countOpenCoursesWithMixedRegimes(
  rows: ReadonlyArray<{ episodeId: string; procedureCode: string; regimeKey: string }>,
): number {
  const groups = new Map<string, Set<string>>();
  for (const row of rows) {
    const key = `${row.episodeId}\0${row.procedureCode}`;
    const set = groups.get(key) ?? new Set<string>();
    set.add(row.regimeKey);
    groups.set(key, set);
  }
  const episodes = new Set<string>();
  for (const [key, set] of groups) {
    if (set.size >= 2) episodes.add(key.split("\0")[0] ?? "");
  }
  episodes.delete("");
  return episodes.size;
}

/** Live sessions that still store an apply mode with fewer than two zones. */
export function countLiveSessionsWithStaleApplyMode(
  rows: ReadonlyArray<{ siteCount: number; siteApplyMode: string | null; status: string }>,
): number {
  const dead = new Set(["CANCELLED", "NO_SHOW", "UNPAID_MISSED", "CLOSED_UNPAID"]);
  return rows.filter(
    (row) =>
      !dead.has(row.status) &&
      row.siteCount <= 1 &&
      row.siteApplyMode != null &&
      row.siteApplyMode !== "",
  ).length;
}

export function regimeKey(input: SessionRegimeSnapshot): string {
  const sites = [...input.siteIds].sort().join(",");
  const fields = stableJson(input.physioFields ?? {});
  return [input.bodyPart ?? "", input.siteApplyMode ?? "", sites, fields].join("|");
}

function stableJson(value: Record<string, unknown>): string {
  const keys = Object.keys(value).sort();
  const sorted: Record<string, unknown> = {};
  for (const key of keys) sorted[key] = value[key];
  return JSON.stringify(sorted);
}
