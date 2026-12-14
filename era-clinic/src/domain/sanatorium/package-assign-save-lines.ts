/**
 * Saxla payload for the package modal.
 * The editor holds one open form. Lines already committed live in `draft`.
 * Saxla posts that draft plus the form only when it is still open.
 * While the form is open, another procedure must not replace the slot.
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

/**
 * All-or-nothing Save. A failed commit wrote nothing, so cuts and the draft
 * stay for one retry. Success clears cuts and keeps only lines the server
 * returned in unplaced.
 */
export function packageAssignDraftAfterCommit<
  T extends { procedureCode: string; qty: number; burnPoolCode?: string | null },
>(input: {
  ok: boolean;
  lines: ReadonlyArray<T>;
  unplaced: ReadonlyArray<{ procedureCode: string; qty: number; burnPoolCode?: string | null }>;
}): { clearCuts: boolean; draft: T[] } {
  if (!input.ok) return { clearCuts: false, draft: [...input.lines] };
  return { clearCuts: true, draft: retainUnplacedDraft(input.lines, input.unplaced) };
}

export type AssignFormSlot = {
  formCode: string | null;
  formBurnPool: string | null;
  formQty: number;
  paramsKey: string;
};

export const EMPTY_ASSIGN_FORM_SLOT: AssignFormSlot = {
  formCode: null,
  formBurnPool: null,
  formQty: 1,
  paramsKey: "",
};

/** True while the parameters overlay is showing a procedure. */
export function assignFormSlotOpen(slot: {
  formCode: string | null;
  formBurnPool: string | null;
}): boolean {
  return Boolean(slot.formCode || slot.formBurnPool);
}

/**
 * openForm / openCatalogLine: a second code is ignored until the open form
 * is added or cancelled. The current slot is returned unchanged.
 */
export function openAssignFormSlot<T extends { formCode: string | null; formBurnPool: string | null }>(
  current: T,
  next: T,
): T {
  if (assignFormSlotOpen(current)) return current;
  return next;
}

/** Form Ləğv et: clear the slot only. Draft lines stay. */
export function cancelAssignFormSlot<TDraft, TExtra>(state: {
  form: AssignFormSlot;
  draft: TDraft;
  extraDraft: TExtra;
}): { form: AssignFormSlot; draft: TDraft; extraDraft: TExtra } {
  return {
    form: { ...EMPTY_ASSIGN_FORM_SLOT },
    draft: state.draft,
    extraDraft: state.extraDraft,
  };
}
