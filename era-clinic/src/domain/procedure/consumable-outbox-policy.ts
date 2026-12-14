/** Pure rules for department-clinic consumable delivery. No I/O. */

export const OUTBOX_PENDING = "PENDING";
export const OUTBOX_SENT = "SENT";
export const OUTBOX_FLAGGED = "FLAGGED";

const BACKOFF_BASE_MS = 30_000;
const BACKOFF_CAP_MS = 2 * 60 * 60 * 1000;

export type ConsumableQtyLine = {
  sku: string;
  qty: number;
  description?: string;
};

export function procedureConsumableSourceRef(orderId: string, index: number): string {
  return `clinic-proc:${orderId}:${index}`;
}

/** Wait grows after each failed attempt. Attempt 1 waits 30s, then doubles, capped at 2h. */
export function outboxBackoffMs(attempts: number): number {
  const step = Math.min(Math.max(attempts - 1, 0), 8);
  return Math.min(BACKOFF_BASE_MS * 2 ** step, BACKOFF_CAP_MS);
}

export function nextOutboxAttemptAt(attempts: number, now: Date): Date {
  return new Date(now.getTime() + outboxBackoffMs(attempts));
}

export function outboxDue(
  row: { status: string; nextAttemptAt: Date | null },
  now: Date,
): boolean {
  if (row.status === OUTBOX_SENT) return false;
  if (row.status !== OUTBOX_PENDING && row.status !== OUTBOX_FLAGGED) return false;
  if (!row.nextAttemptAt) return true;
  return row.nextAttemptAt.getTime() <= now.getTime();
}

const YMD = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Department clinics post on the hotel open business day.
 * A wall-clock Baku date is not an input: a missing hotel date stays unresolved.
 */
export function departmentBusinessDate(hotelBusinessDate: string | null | undefined): string | null {
  const ymd = hotelBusinessDate?.trim() ?? "";
  return YMD.test(ymd) ? ymd : null;
}

export function selectCompletionConsumables(input: {
  ttk: ConsumableQtyLine[];
  manual?: ConsumableQtyLine[] | null;
  overrideAllowed: boolean;
}): { lines: ConsumableQtyLine[]; override: boolean; ignoredManual: boolean } {
  if (input.manual == null) {
    return { lines: input.ttk, override: false, ignoredManual: false };
  }
  if (input.overrideAllowed) {
    return { lines: input.manual, override: true, ignoredManual: false };
  }
  return { lines: input.ttk, override: false, ignoredManual: true };
}

export type ProcedureOutboxPlan = {
  organizationId: string;
  sourceRef: string;
  payloadJson: string;
  status: typeof OUTBOX_PENDING | typeof OUTBOX_FLAGGED;
  lastError: string | null;
  flaggedReason: string | null;
};

export function planProcedureOutboxRows(input: {
  orderId: string;
  clinicOrganizationId: string;
  hotelOrganizationId: string | null;
  businessDate: string | null;
  lines: Array<{ sku?: string | null; qty?: number | null }>;
  hotelProblem: string | null;
}): ProcedureOutboxPlan[] {
  const businessDate = departmentBusinessDate(input.businessDate);
  const hotelOrganizationId = input.hotelOrganizationId?.trim() || null;
  const flaggedReason = !hotelOrganizationId
    ? input.hotelProblem || "hotelOrganizationId missing"
    : !businessDate
      ? input.hotelProblem || "hotel business date unavailable"
      : null;
  const status = flaggedReason ? OUTBOX_FLAGGED : OUTBOX_PENDING;
  const rows: ProcedureOutboxPlan[] = [];
  let index = 0;
  for (const line of input.lines) {
    const sku = line.sku?.trim();
    const qty = Number(line.qty);
    if (!sku || !(qty > 0)) continue;
    const sourceRef = procedureConsumableSourceRef(input.orderId, index);
    index += 1;
    rows.push({
      organizationId: input.clinicOrganizationId,
      sourceRef,
      status,
      lastError: flaggedReason,
      flaggedReason,
      payloadJson: JSON.stringify({
        organizationId: hotelOrganizationId ?? "",
        clinicOrganizationId: input.clinicOrganizationId,
        businessDate: businessDate ?? "",
        sku,
        qty,
        source: "clinic",
        sourceRef,
      }),
    });
  }
  return rows;
}

/** Same hotel payload as a procedure line. source stays `clinic` so night audit keeps purpose `procedure_consumable`. */
export function planKeyedOutboxRows(input: {
  clinicOrganizationId: string;
  hotelOrganizationId: string | null;
  businessDate: string | null;
  hotelProblem: string | null;
  rows: Array<{ sourceRef: string; sku: string; qty: number }>;
}): ProcedureOutboxPlan[] {
  const businessDate = departmentBusinessDate(input.businessDate);
  const hotelOrganizationId = input.hotelOrganizationId?.trim() || null;
  const flaggedReason = !hotelOrganizationId
    ? input.hotelProblem || "hotelOrganizationId missing"
    : !businessDate
      ? input.hotelProblem || "hotel business date unavailable"
      : null;
  const status = flaggedReason ? OUTBOX_FLAGGED : OUTBOX_PENDING;
  return input.rows
    .filter((row) => row.sku.trim() && row.qty > 0 && row.sourceRef.trim())
    .map((row) => ({
      organizationId: input.clinicOrganizationId,
      sourceRef: row.sourceRef,
      status,
      lastError: flaggedReason,
      flaggedReason,
      payloadJson: JSON.stringify({
        organizationId: hotelOrganizationId ?? "",
        clinicOrganizationId: input.clinicOrganizationId,
        businessDate: businessDate ?? "",
        sku: row.sku.trim(),
        qty: row.qty,
        source: "clinic",
        sourceRef: row.sourceRef,
      }),
    }));
}

/**
 * Status update and outbox inserts share one transaction.
 * The hotel HTTP flush runs only after that transaction commits.
 * A flush error does not undo the completion.
 */
export async function commitProcedureCompletion<TTx, TResult>(deps: {
  transaction: (fn: (tx: TTx) => Promise<TResult>) => Promise<TResult>;
  markCompleted: (tx: TTx) => Promise<TResult>;
  writeOutbox: (tx: TTx) => Promise<void>;
  flush: () => Promise<void>;
}): Promise<TResult> {
  const updated = await deps.transaction(async (tx) => {
    const row = await deps.markCompleted(tx);
    await deps.writeOutbox(tx);
    return row;
  });
  try {
    await deps.flush();
  } catch (err) {
    const message = err instanceof Error ? err.message : "flush failed";
    console.warn(`[clinic-consumable] outbox flush failed: ${message}`);
  }
  return updated;
}
