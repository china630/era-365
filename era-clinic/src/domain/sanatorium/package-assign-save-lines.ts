/**
 * Saxla payload for the package modal.
 * The editor holds one open form. Lines already committed live in `draft`.
 * Opening the next procedure used to replace that form without writing it
 * into `draft`, so one Saxla posted only the committed lines (prod: a single
 * darsonval row while later procedures were still only in the form slot).
 */

export type PackageSaveIdentity = {
  procedureCode: string;
  qty: number;
  burnPoolCode?: string | null;
};

export function linesForPackageSave<T extends PackageSaveIdentity>(
  draft: ReadonlyArray<T>,
  openForm: T | null,
  regimeOf: (line: T) => string,
): T[] {
  const base = draft.filter((row) => row.qty > 0);
  if (!openForm || openForm.qty < 1) return [...base];
  const openRegime = regimeOf(openForm);
  const same = base.find(
    (row) =>
      row.procedureCode === openForm.procedureCode &&
      (row.burnPoolCode ?? null) === (openForm.burnPoolCode ?? null) &&
      regimeOf(row) === openRegime,
  );
  if (!same) return [...base, openForm];
  return base.map((row) => (row === same ? { ...row, qty: row.qty + openForm.qty } : row));
}

/** Sessions that did not persist. The form keeps these for a retry. */
export function retainUnplacedDraft<
  T extends { procedureCode: string; qty: number; burnPoolCode?: string | null },
>(
  posted: ReadonlyArray<T>,
  unplaced: ReadonlyArray<{ procedureCode: string; qty: number; burnPoolCode?: string | null }>,
): T[] {
  const left = unplaced.map((row) => ({
    procedureCode: row.procedureCode,
    burnPoolCode: row.burnPoolCode ?? null,
    qty: Math.max(0, Math.floor(row.qty) || 0),
  }));
  const kept: T[] = [];
  for (const line of posted) {
    const hit = left.find(
      (row) =>
        row.qty > 0 &&
        row.procedureCode === line.procedureCode &&
        row.burnPoolCode === (line.burnPoolCode ?? null),
    );
    if (!hit) continue;
    const qty = Math.min(line.qty, hit.qty);
    hit.qty -= qty;
    if (qty > 0) kept.push({ ...line, qty });
  }
  return kept;
}
