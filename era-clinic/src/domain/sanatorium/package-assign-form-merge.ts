import { regimeOfAssignRow as regimeOf } from "@/domain/sanatorium/package-assign-draft";

export type FormMergeAssignedRow = {
  procedureCode: string;
  packageQuotaCode?: string | null;
  siteIds?: string[] | null;
  siteLaterality?: Record<string, "LEFT" | "RIGHT" | "BOTH" | null> | null;
  siteApplyMode?: "TURN" | "TOGETHER" | null;
  physioFields?: Record<string, unknown> | null;
  regimeKey?: string;
};

export type FormMergeLine = {
  procedureCode: string;
  burnPoolCode?: string | null;
  siteIds?: string[] | null;
  siteLaterality?: Record<string, "LEFT" | "RIGHT" | "BOTH" | null> | null;
  siteApplyMode?: "TURN" | "TOGETHER" | null;
  physioFields?: Record<string, unknown> | null;
  fingerprint?: string;
};

function formQuota(line: FormMergeLine): string {
  return line.burnPoolCode || line.procedureCode;
}

/** Same regime fingerprint as an assigned card / draft line. */
export function assignedMatchesFormLine(
  row: FormMergeAssignedRow,
  line: FormMergeLine,
  menuQuotaForRow: string,
): boolean {
  if (row.procedureCode !== line.procedureCode) return false;
  if (menuQuotaForRow !== formQuota(line)) return false;
  const lineRegime = line.fingerprint ?? regimeOf(line);
  return regimeOf(row) === lineRegime;
}

/**
 * When the form adds package qty for a procedure already on the board, merge into
 * that lane instead of creating a second card (exact regime first, else a single
 * same-SKU lane — room 903 bath without a spurious second card).
 */
export function findAssignedFormMergeTarget(
  assigned: FormMergeAssignedRow[],
  line: FormMergeLine,
  menuQuotaForRow: (row: FormMergeAssignedRow) => string,
): FormMergeAssignedRow | undefined {
  const exact = assigned.find((row) => assignedMatchesFormLine(row, line, menuQuotaForRow(row)));
  if (exact) return exact;

  const quota = formQuota(line);
  const sameSku = assigned.filter(
    (row) => row.procedureCode === line.procedureCode && menuQuotaForRow(row) === quota,
  );
  if (sameSku.length === 1) return sameSku[0];
  return undefined;
}

/** Goal bump for a merged form add; mirrors bumpLanePlus maxGoal gate. */
export function packageFormMergedGoal(
  currentGoal: number,
  addQty: number,
  maxGoal: number,
): { ok: true; nextGoal: number } | { ok: false } {
  if (addQty < 1) return { ok: false };
  const nextGoal = currentGoal + addQty;
  if (nextGoal > maxGoal) return { ok: false };
  return { ok: true, nextGoal };
}