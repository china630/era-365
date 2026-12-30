import { Prisma } from "@prisma/client";

jest.mock("@/lib/fnb-org-profile", () => ({
  getFnbOrgProfile: jest.fn(),
}));

jest.mock("@/lib/prisma", () => ({
  prisma: {
    ticketLine: { findMany: jest.fn(), update: jest.fn(), create: jest.fn(), findFirst: jest.fn() },
    ticket: { findUnique: jest.fn(), update: jest.fn(), findFirst: jest.fn(), create: jest.fn() },
    posTable: { findFirst: jest.fn(), update: jest.fn(), updateMany: jest.fn() },
    fnbPrintRoute: { findFirst: jest.fn() },
    staffRoster: { findMany: jest.fn(), update: jest.fn() },
    $transaction: jest.fn((fn: (tx: unknown) => Promise<unknown>) => fn((jest.requireMock("@/lib/prisma") as { prisma: unknown }).prisma)),
  },
}));

const { prisma } = jest.requireMock("@/lib/prisma") as {
  prisma: {
    ticketLine: { findMany: jest.Mock; update: jest.Mock; create: jest.Mock };
    ticket: { findUnique: jest.Mock; update: jest.Mock };
    fnbPrintRoute: { findFirst: jest.Mock };
  };
};

describe("ticket batch move / op helpers", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("recalculateTicketTotals uses transaction client reads", async () => {
    const { recalculateTicketTotals } = await import("@/lib/ticket-helpers");
    prisma.ticketLine.findMany.mockResolvedValue([
      { qty: 2, unitPriceAzn: "5", kitchenStatus: "SENT", lineOp: "NONE" },
    ]);
    prisma.ticket.findUnique.mockResolvedValue({ discountPercent: 0, discountAzn: 0 });
    prisma.ticket.update.mockResolvedValue({ id: "t1", subtotalAzn: 10, totalAzn: 10 });

    await recalculateTicketTotals("t1", prisma as never);

    expect(prisma.ticketLine.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ ticketId: "t1" }) }),
    );
    expect(prisma.ticket.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "t1" },
        data: expect.objectContaining({ subtotalAzn: 10, totalAzn: 10 }),
      }),
    );
  });

  it("recalculateTicketTotals applies discount amount", async () => {
    const { recalculateTicketTotals } = await import("@/lib/ticket-helpers");
    prisma.ticketLine.findMany.mockResolvedValue([
      { qty: 1, unitPriceAzn: "20", kitchenStatus: "NEW", lineOp: "NONE" },
    ]);
    prisma.ticket.findUnique.mockResolvedValue({ discountPercent: 0, discountAzn: 5 });
    prisma.ticket.update.mockResolvedValue({});

    await recalculateTicketTotals("t1", prisma as never);

    expect(prisma.ticket.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ totalAzn: 15 }),
      }),
    );
  });

  it("asTicketMoveError maps Prisma P2025 to NOT_FOUND", async () => {
    const { asTicketMoveError, TicketMoveError } = await import("@/lib/services/ticket-move-error");
    const err = new Prisma.PrismaClientKnownRequestError("msg", {
      code: "P2025",
      clientVersion: "test",
    });
    const mapped = asTicketMoveError(err);
    expect(mapped).toBeInstanceOf(TicketMoveError);
    expect(mapped.code).toBe("NOT_FOUND");
  });

  it("outletPrecheckHasRelayDelivery is false without active relay printer", async () => {
    const { outletPrecheckHasRelayDelivery } = await import("@/lib/precheck-printer");
    prisma.fnbPrintRoute.findFirst.mockResolvedValue({
      printer: { active: true, printRelayDeviceId: null },
    });
    await expect(outletPrecheckHasRelayDelivery("org", "out")).resolves.toBe(false);
  });

  it("outletPrecheckHasRelayDelivery is true with active relay id", async () => {
    const { outletPrecheckHasRelayDelivery } = await import("@/lib/precheck-printer");
    prisma.fnbPrintRoute.findFirst.mockResolvedValue({
      printer: { active: true, printRelayDeviceId: "relay-1" },
    });
    await expect(outletPrecheckHasRelayDelivery("org", "out")).resolves.toBe(true);
  });

  it("webPrecheckPrinterConfiguredFromJob is false without relay on the job", async () => {
    const { webPrecheckPrinterConfiguredFromJob } = await import("@/lib/precheck-printer");
    expect(webPrecheckPrinterConfiguredFromJob({})).toBe(false);
    expect(
      webPrecheckPrinterConfiguredFromJob({ relayDeviceId: "r1", relayStatus: null }),
    ).toBe(false);
  });

  it("webPrecheckPrinterConfiguredFromJob is true when job has relay delivery fields", async () => {
    const { webPrecheckPrinterConfiguredFromJob } = await import("@/lib/precheck-printer");
    expect(
      webPrecheckPrinterConfiguredFromJob({ relayDeviceId: "relay-1", relayStatus: "PENDING" }),
    ).toBe(true);
  });

  it("closeEmptySourceTicketInTx keeps ticket open when only İkram line remains", async () => {
    const { closeEmptySourceTicketInTx } = await import("@/lib/ticket-helpers");
    const tx = {
      ticket: {
        findFirst: jest.fn().mockResolvedValue({
          id: "t1",
          status: "OPEN",
          tableId: "tbl1",
          lines: [{ kitchenStatus: "SENT" }],
        }),
        update: jest.fn(),
      },
      posTable: { updateMany: jest.fn() },
    };
    const closed = await closeEmptySourceTicketInTx(tx as never, "org", "t1");
    expect(closed).toBe(false);
    expect(tx.ticket.update).not.toHaveBeenCalled();
  });

  it("closeEmptySourceTicketInTx voids when every line is VOID", async () => {
    const { closeEmptySourceTicketInTx } = await import("@/lib/ticket-helpers");
    const tx = {
      ticket: {
        findFirst: jest.fn().mockResolvedValue({
          id: "t1",
          status: "OPEN",
          tableId: "tbl1",
          lines: [{ kitchenStatus: "VOID" }, { kitchenStatus: "VOID" }],
        }),
        update: jest.fn().mockResolvedValue({}),
      },
      posTable: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
    };
    const closed = await closeEmptySourceTicketInTx(tx as never, "org", "t1");
    expect(closed).toBe(true);
    expect(tx.ticket.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: "VOID" }),
      }),
    );
  });

  it("applyLineOpWithOptionalQty rejects invalid qty", async () => {
    const { applyLineOpWithOptionalQty, InvalidLineOpQtyError } = await import(
      "@/lib/services/ticket-line-partial-op"
    );
    const line = {
      id: "l1",
      ticketId: "t1",
      organizationId: "org",
      description: "Tea",
      qty: 3,
      unitPriceAzn: "2",
      kitchenStatus: "SENT",
      menuItemId: null,
      seatNo: null,
      notes: null,
      firedAt: null,
    };
    const tx = { ticketLine: { update: jest.fn(), create: jest.fn() } };
    await expect(
      applyLineOpWithOptionalQty(tx as never, line, 0, () => ({
        lineOp: "VOID",
        lineOpReasonId: null,
        lineOpBy: "w1",
        lineOpAt: new Date(),
        kitchenStatus: "VOID",
      })),
    ).rejects.toBeInstanceOf(InvalidLineOpQtyError);
  });

  it("applyLineOpWithOptionalQty splits line for partial void qty", async () => {
    const { applyLineOpWithOptionalQty } = await import("@/lib/services/ticket-line-partial-op");
    const tx = {
      ticketLine: {
        update: jest.fn().mockResolvedValue({}),
        create: jest.fn().mockResolvedValue({ id: "split-1" }),
      },
      ticketLineModifier: {
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn().mockResolvedValue({}),
      },
    };
    const line = {
      id: "l1",
      ticketId: "t1",
      organizationId: "org",
      description: "Tea",
      qty: 3,
      unitPriceAzn: "2",
      kitchenStatus: "SENT",
      menuItemId: null,
      seatNo: null,
      notes: null,
      firedAt: new Date(),
    };
    await applyLineOpWithOptionalQty(tx as never, line, 1, () => ({
      lineOp: "VOID",
      lineOpReasonId: null,
      lineOpBy: "w1",
      lineOpAt: new Date(),
      kitchenStatus: "VOID",
    }));
    expect(tx.ticketLine.update).toHaveBeenCalledWith({
      where: { id: "l1" },
      data: { qty: 2 },
    });
    expect(tx.ticketLine.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ qty: 1, description: "Tea" }),
      }),
    );
    expect(tx.ticketLine.update).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: { id: "split-1" },
        data: expect.objectContaining({ kitchenStatus: "VOID" }),
      }),
    );
  });
});

describe("moveTicketLinesBatch (mocked prisma transaction)", () => {
  it("invokes recalculate for source and target inside the transaction", async () => {
    const helpers = await import("@/lib/ticket-helpers");
    const recalculateTicketTotals = jest.spyOn(helpers, "recalculateTicketTotals").mockResolvedValue({} as never);
    const closeEmptySourceTicketInTx = jest
      .spyOn(helpers, "closeEmptySourceTicketInTx")
      .mockResolvedValue(true);
    const { moveTicketLinesBatch } = await import("@/lib/services/ticket-merge.service");
    const tx = {
      ticket: {
        findFirst: jest
          .fn()
          .mockResolvedValueOnce({ id: "src", outletId: "o1", status: "OPEN", tableId: "tbl1" })
          .mockResolvedValueOnce({ id: "tgt", outletId: "o1", status: "OPEN" }),
        create: jest.fn().mockResolvedValue({ id: "tgt" }),
      },
      ticketLine: {
        findFirst: jest.fn().mockResolvedValue({ id: "l1" }),
        update: jest.fn().mockResolvedValue({}),
      },
      posTable: {
        findFirst: jest.fn().mockResolvedValue({ id: "tbl2", currentTicketId: null }),
        update: jest.fn().mockResolvedValue({}),
      },
    };
    (jest.requireMock("@/lib/prisma") as { prisma: { $transaction: jest.Mock } }).prisma.$transaction.mockImplementation(
      async (fn: (inner: typeof tx) => Promise<unknown>) => fn(tx),
    );

    await moveTicketLinesBatch("org", "src", ["l1"], { targetTableId: "tbl2" }, "Waiter");

    expect(recalculateTicketTotals).toHaveBeenCalledWith("src", tx);
    expect(recalculateTicketTotals).toHaveBeenCalledWith("tgt", tx);
    expect(closeEmptySourceTicketInTx).toHaveBeenCalledWith(tx, "org", "src");
    recalculateTicketTotals.mockRestore();
    closeEmptySourceTicketInTx.mockRestore();
  });
});