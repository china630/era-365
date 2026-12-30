jest.mock("@/lib/services/manager-request-guards.service", () => ({
  assertNoBlockingManagerRequests: jest.fn(async () => undefined),
  ManagerRequestGuardError: class extends Error {},
}));

import { applyDesktopOp } from "@/lib/services/fnb-desktop-ops.service";

const updateMany = jest.fn(async () => ({ count: 0 }));
const findFirst = jest.fn();

jest.mock("@/lib/prisma", () => ({
  prisma: {
    fnbDesktopDevice: { findFirst: jest.fn(async () => ({ appVersion: "0.1.5" })) },
    printJob: {
      findFirst: (...args: unknown[]) => findFirst(...args),
      updateMany: (...args: unknown[]) => updateMany(...args),
      create: jest.fn(),
    },
    ticket: { findFirst: jest.fn() },
    ticketLine: { findFirst: jest.fn() },
  },
}));
jest.mock("@/lib/ticket.service", () => ({}));
jest.mock("@/lib/services/ticket-merge.service", () => ({}));
jest.mock("@/lib/ticket-helpers", () => ({}));
jest.mock("@/lib/satellite-audit", () => ({ recordFbAudit: async () => undefined }));
jest.mock("@/lib/services/fnb-desktop-pay.service", () => ({
  applyDesktopPayOp: async () => null,
}));
jest.mock("@/lib/services/fnb-desktop-shift.service", () => ({
  applyDesktopShiftOp: async () => null,
}));
jest.mock("@/lib/kitchen-fire.service", () => ({
  executeKitchenFire: async () => ({ firedCount: 0, blocked: false, batchId: null, deliveryMode: "BOTH", printWarnings: [] }),
  desktopUsesServerKitchenFire: () => false,
}));
jest.mock("@/lib/kds-line-update.service", () => ({
  updateTicketLineKitchenStatus: async () => ({}),
}));
jest.mock("@/lib/kitchen-aux-print.service", () => ({
  enqueueKitchenMoveChit: async () => undefined,
  enqueueKitchenVoidChit: async () => undefined,
}));
jest.mock("@/lib/staff-roster-session", () => ({
  resolveSessionStaffRosterId: async () => null,
}));

describe("print.relay replay", () => {
  beforeEach(() => {
    updateMany.mockClear();
    findFirst.mockReset();
  });

  it("does not reset relayStatus when job is already PRINTING", async () => {
    findFirst.mockResolvedValue({
      id: "job-1",
      status: "PRINTING",
      relayStatus: "DELIVERED",
      relayDeviceId: "relay-1",
      clientPrintJobId: "cop-1",
    });
    const result = await applyDesktopOp({
      organizationId: "org-1",
      outletId: "out-1",
      deviceId: "dev-1",
      session: {
        sub: "u1",
        login: "waiter",
        role: "FB_WAITER",
        organizationId: "org-1",
        permissions: ["api:tickets.open"],
      },
      kind: "print.relay",
      payload: { clientPrintJobId: "cop-1", relayDeviceId: "relay-2", type: "RECEIPT" },
      clientOpId: "cop-1",
    });
    expect(result.ok).toBe(true);
    expect(updateMany).not.toHaveBeenCalled();
  });
});