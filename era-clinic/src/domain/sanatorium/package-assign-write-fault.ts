/**
 * Integration-test fault injection. Production leaves the budget unset.
 * `succeedsBeforeThrow` is how many noted writes may commit inside the
 * transaction before the next one throws. The surrounding episode transaction
 * rolls those writes back.
 */
let budget: number | null = null;

export function armPackageAssignWriteFault(succeedsBeforeThrow: number): void {
  budget = Math.max(0, Math.floor(succeedsBeforeThrow));
}

export function clearPackageAssignWriteFault(): void {
  budget = null;
}

export function notePackageAssignWrite(): void {
  if (budget == null) return;
  if (budget <= 0) {
    budget = null;
    const err = new Error("INJECTED_WRITE_FAULT");
    (err as { code?: string }).code = "INJECTED_WRITE_FAULT";
    throw err;
  }
  budget -= 1;
}

/** Flips a row between read and updateMany so a missing status filter is visible. */
export const adjustWriteProbe: { beforeUpdate: null | (() => Promise<void>) } = {
  beforeUpdate: null,
};

export async function runAdjustWriteProbe(): Promise<void> {
  if (adjustWriteProbe.beforeUpdate) await adjustWriteProbe.beforeUpdate();
}
