import { regimeFingerprint } from "@/domain/sanatorium/regime-key";

type RegimeRow = {
  siteIds?: string[] | null;
  siteLaterality?: Record<string, "LEFT" | "RIGHT" | "BOTH" | null> | null;
  siteApplyMode?: "TURN" | "TOGETHER" | null;
  physioFields?: Record<string, unknown> | null;
  regimeKey?: string;
};

/**
 * Prefer the live fingerprint when the row carries sites or physio.
 * A paid list row may only have regimeKey.
 */
export function regimeOfAssignRow(row: RegimeRow): string {
  const hasShape =
    row.physioFields !== undefined ||
    row.siteIds !== undefined ||
    row.siteApplyMode !== undefined ||
    row.siteLaterality !== undefined;
  if (hasShape) return regimeFingerprint(row);
  return row.regimeKey || "";
}

/** Keep both notes when two rows of the same regime are merged. */
export function mergeDraftNotes(left: string, right: string): string {
  const a = left.trim();
  const b = right.trim();
  if (!a) return b;
  if (!b || a === b) return a;
  return `${a}\n${b}`;
}

export type MergeDraftLine = {
  key: string;
  procedureCode: string;
  qty: number;
  note: string;
  burnPoolCode?: string | null;
  siteIds?: string[] | null;
  siteLaterality?: Record<string, "LEFT" | "RIGHT" | "BOTH" | null> | null;
  siteApplyMode?: "TURN" | "TOGETHER" | null;
  physioFields?: Record<string, unknown> | null;
  regimeKey?: string;
};

export function mergeDraft<T extends MergeDraftLine>(
  prev: T[],
  line: Omit<T, "key">,
): T[] {
  const same = prev.find(
    (row) =>
      row.procedureCode === line.procedureCode &&
      (row.burnPoolCode ?? null) === (line.burnPoolCode ?? null) &&
      regimeOfAssignRow(row) === regimeOfAssignRow(line),
  );
  if (same) {
    return prev.map((row) =>
      row.key === same.key
        ? { ...row, qty: row.qty + line.qty, note: mergeDraftNotes(row.note, line.note) }
        : row,
    );
  }
  return [
    ...prev,
    {
      ...line,
      key: `${line.procedureCode}-${Date.now()}`,
    } as T,
  ];
}
