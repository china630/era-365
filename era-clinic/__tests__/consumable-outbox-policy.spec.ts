import {
  OUTBOX_FLAGGED,
  OUTBOX_PENDING,
  OUTBOX_SENT,
  commitProcedureCompletion,
  departmentBusinessDate,
  nextOutboxAttemptAt,
  outboxBackoffMs,
  outboxDue,
  planProcedureOutboxRows,
  procedureConsumableSourceRef,
  selectCompletionConsumables,
} from "../src/domain/procedure/consumable-outbox-policy";

describe("procedure consumable outbox policy", () => {
  it("keeps a stable idempotency key", () => {
    expect(procedureConsumableSourceRef("order-1", 0)).toBe("clinic-proc:order-1:0");
    expect(procedureConsumableSourceRef("order-1", 0)).toBe(
      procedureConsumableSourceRef("order-1", 0),
    );
  });

  it("uses the hotel business day and leaves a missing day unresolved", () => {
    expect(departmentBusinessDate("2026-12-13")).toBe("2026-12-13");
    expect(departmentBusinessDate(" 2026-12-13 ")).toBe("2026-12-13");
    expect(departmentBusinessDate(null)).toBeNull();
    expect(departmentBusinessDate("not-a-date")).toBeNull();
  });

  it("backs off and skips rows that are not due", () => {
    expect(outboxBackoffMs(1)).toBe(30_000);
    expect(outboxBackoffMs(2)).toBe(60_000);
    expect(outboxBackoffMs(20)).toBe(2 * 60 * 60 * 1000);
    const now = new Date("2026-12-14T08:00:00.000Z");
    const later = nextOutboxAttemptAt(1, now);
    expect(later.getTime() - now.getTime()).toBe(30_000);
    expect(outboxDue({ status: OUTBOX_PENDING, nextAttemptAt: null }, now)).toBe(true);
    expect(outboxDue({ status: OUTBOX_FLAGGED, nextAttemptAt: later }, now)).toBe(false);
    expect(outboxDue({ status: OUTBOX_FLAGGED, nextAttemptAt: now }, now)).toBe(true);
    expect(outboxDue({ status: OUTBOX_SENT, nextAttemptAt: null }, now)).toBe(false);
  });

  it("flags a department row when the hotel organization or business day is missing", () => {
    const missingHotel = planProcedureOutboxRows({
      orderId: "order-1",
      clinicOrganizationId: "clinic-1",
      hotelOrganizationId: null,
      businessDate: null,
      lines: [{ sku: "PAD-1", qty: 1 }],
      hotelProblem: null,
    });
    expect(missingHotel).toHaveLength(1);
    expect(missingHotel[0]?.status).toBe(OUTBOX_FLAGGED);
    expect(missingHotel[0]?.sourceRef).toBe("clinic-proc:order-1:0");
    expect(missingHotel[0]?.flaggedReason).toMatch(/hotelOrganizationId/);
    expect(missingHotel[0]?.payloadJson).toContain("PAD-1");

    const ready = planProcedureOutboxRows({
      orderId: "order-1",
      clinicOrganizationId: "clinic-1",
      hotelOrganizationId: "hotel-1",
      businessDate: "2026-12-13",
      lines: [
        { sku: " ", qty: 1 },
        { sku: "PAD-1", qty: 2 },
      ],
      hotelProblem: null,
    });
    expect(ready).toHaveLength(1);
    expect(ready[0]?.status).toBe(OUTBOX_PENDING);
    const payload = JSON.parse(ready[0]!.payloadJson) as {
      organizationId: string;
      businessDate: string;
      sku: string;
    };
    expect(payload.organizationId).toBe("hotel-1");
    expect(payload.businessDate).toBe("2026-12-13");
    expect(payload.sku).toBe("PAD-1");
  });

  it("keeps the TTK unless an override is allowed", () => {
    const ttk = [{ sku: "TTK-1", qty: 1 }];
    const manual = [{ sku: "OTHER", qty: 9 }];
    expect(selectCompletionConsumables({ ttk, overrideAllowed: false }).lines).toEqual(ttk);
    expect(
      selectCompletionConsumables({ ttk, manual, overrideAllowed: false }),
    ).toMatchObject({ lines: ttk, override: false, ignoredManual: true });
    expect(
      selectCompletionConsumables({ ttk, manual, overrideAllowed: true }),
    ).toMatchObject({ lines: manual, override: true, ignoredManual: false });
  });

  it("writes the outbox in the same transaction as completion and flushes after", async () => {
    const order: string[] = [];
    const result = await commitProcedureCompletion({
      transaction: async (fn) => {
        order.push("begin");
        const value = await fn("tx");
        order.push("commit");
        return value;
      },
      markCompleted: async () => {
        order.push("status");
        return { id: "order-1" };
      },
      writeOutbox: async () => {
        order.push("outbox");
      },
      flush: async () => {
        order.push("flush");
      },
    });
    expect(result).toEqual({ id: "order-1" });
    expect(order).toEqual(["begin", "status", "outbox", "commit", "flush"]);
  });

  it("does not flush when the status write fails", async () => {
    const order: string[] = [];
    await expect(
      commitProcedureCompletion({
        transaction: async (fn) => fn("tx"),
        markCompleted: async () => {
          order.push("status");
          throw new Error("status failed");
        },
        writeOutbox: async () => {
          order.push("outbox");
        },
        flush: async () => {
          order.push("flush");
        },
      }),
    ).rejects.toThrow("status failed");
    expect(order).toEqual(["status"]);
  });

  it("keeps the completion when the flush fails", async () => {
    const result = await commitProcedureCompletion({
      transaction: async (fn) => fn("tx"),
      markCompleted: async () => ({ id: "order-1" }),
      writeOutbox: async () => undefined,
      flush: async () => {
        throw new Error("hotel down");
      },
    });
    expect(result).toEqual({ id: "order-1" });
  });
});
