import { applyDesktopOp } from "@/lib/services/fnb-desktop-ops.service";

jest.mock("@/lib/prisma", () => ({
  prisma: {
    ticket: { findFirst: jest.fn(async () => ({ id: "srv-t1", status: "OPEN" })) },
    ticketLine: { findFirst: jest.fn(async () => ({ id: "srv-l1", kitchenStatus: "FIRED" })) },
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

describe("desktop ops permissions", () => {
  it("rejects a ticket mutation without a staff session", async () => {
    const result = await applyDesktopOp({
      organizationId: "org-1",
      outletId: "out-1",
      deviceId: "dev-1",
      session: null,
      kind: "ticket.open",
      payload: { clientTicketId: "t1" },
      clientOpId: "op-1",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.status).toBe(401);
  });

  it("rejects void without the void permission", async () => {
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
      kind: "ticket.voidLine",
      payload: { clientTicketId: "t1", reason: "guest left" },
      clientOpId: "op-2",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.status).toBe(403);
  });

  it("rejects an unknown kind", async () => {
    const result = await applyDesktopOp({
      organizationId: "org-1",
      outletId: "out-1",
      deviceId: "dev-1",
      session: null,
      kind: "nope",
      payload: {},
      clientOpId: "op-3",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.status).toBe(400);
  });
});
