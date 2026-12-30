jest.mock("@era/satellite-kit", () => ({
  searchFinanceCatalog: jest.fn(),
}));

jest.mock("@/lib/kitchen-fire.service", () => ({
  executeKitchenFire: jest.fn(),
  desktopUsesServerKitchenFire: jest.fn(() => false),
}));
jest.mock("@/lib/kds-line-update.service", () => ({
  updateTicketLineKitchenStatus: jest.fn(),
}));
jest.mock("@/lib/kitchen-aux-print.service", () => ({
  enqueueKitchenMoveChit: jest.fn(),
}));
jest.mock("@/lib/print-job-relay.service", () => ({
  applyRelayPrintAck: jest.fn(),
  PRINT_ERROR_OUTCOME_UNKNOWN: "print_outcome_unknown",
  PRINT_ERROR_PRINTER_UNREACHABLE: "printer_unreachable",
}));

jest.mock("@/lib/prisma", () => ({
  prisma: {
    ticket: { findFirst: jest.fn() },
    ticketLine: { findFirst: jest.fn() },
  },
}));

jest.mock("@/lib/ticket.service", () => ({
  addTicketLines: jest.fn(),
}));

jest.mock("@/lib/services/ticket-merge.service", () => ({}));
jest.mock("@/lib/ticket-helpers", () => ({
  recalculateTicketTotals: jest.fn(async () => ({ totalAzn: 0 })),
}));
jest.mock("@/lib/satellite-audit", () => ({ recordFbAudit: async () => undefined }));
jest.mock("@/lib/services/fnb-desktop-pay.service", () => ({
  applyDesktopPayOp: async () => null,
}));
jest.mock("@/lib/services/fnb-desktop-shift.service", () => ({
  applyDesktopShiftOp: async () => null,
}));
jest.mock("@/lib/services/manager-request-guards.service", () => ({
  assertNoBlockingManagerRequests: jest.fn(async () => undefined),
  ManagerRequestGuardError: class extends Error {},
}));

import { applyDesktopOp } from "@/lib/services/fnb-desktop-ops.service";
import { prisma } from "@/lib/prisma";

describe("desktop addLine idempotency vs outlet mismatch", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (prisma.ticket.findFirst as jest.Mock).mockResolvedValue({
      id: "srv-t1",
      status: "OPEN",
      outletId: "out-ticket",
    });
    (prisma.ticketLine.findFirst as jest.Mock).mockResolvedValue({ id: "line-1" });
  });

  it("returns existing line before outlet mismatch check", async () => {
    const result = await applyDesktopOp({
      organizationId: "org",
      outletId: "out-device",
      deviceId: "dev",
      session: {
        sub: "u1",
        login: "w",
        role: "FB_WAITER",
        fbRole: "FB_WAITER",
        organizationId: "org",
        permissions: ["api:tickets.lines"],
      },
      kind: "ticket.addLine",
      payload: { clientTicketId: "t1", clientLineId: "cid-1" },
      clientOpId: "op-1",
    });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.body.lineId).toBe("line-1");
  });
});