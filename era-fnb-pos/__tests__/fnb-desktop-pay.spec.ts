import { randomBytes } from "node:crypto";
import { applyDesktopPayOp } from "@/lib/services/fnb-desktop-pay.service";

function testManagerPin(): string {
  return randomBytes(2).toString("hex");
}

const createPayment = jest.fn();
const closeTicket = jest.fn();

jest.mock("@/lib/prisma", () => ({
  prisma: {
    ticket: {
      findFirst: jest.fn(async () => ({
        id: "srv-t1",
        status: "OPEN",
        roomNumberLabel: null,
        guestName: null,
        outletId: "out-1",
        tableId: null,
      })),
      update: jest.fn(async () => ({})),
      findMany: jest.fn(async () => []),
    },
    ticketPayment: { findFirst: jest.fn(async () => ({ id: "p1", method: "CARD" })) },
  },
}));
jest.mock("@/lib/services/ticket-payments.service", () => ({
  createPayment: (...args: unknown[]) => createPayment(...args),
  closeTicket: (...args: unknown[]) => closeTicket(...args),
  refundTicketPayment: jest.fn(),
  changeClosedCheckTender: jest.fn(),
  transferPaidTicketToRoom: jest.fn(),
  retryTicketFiscal: jest.fn(),
  verifyManagerPin: jest.fn(),
  TicketPaymentRouteError: class TicketPaymentRouteError extends Error {
    httpStatus = 400;
    code = "X";
  },
  ManagerPinError: class ManagerPinError extends Error {
    code = "INVALID_MANAGER_PIN";
  },
}));
jest.mock("@/lib/ticket.service", () => ({}));
jest.mock("@/lib/billing-router", () => ({}));
jest.mock("@/lib/pms-bridge-client", () => ({ listInHouseGuests: async () => [] }));
jest.mock("@/lib/fnb-module-gate", () => ({ assertHotelFnbFeature: async () => undefined }));
jest.mock("@/lib/ticket-helpers", () => ({ isUuid: () => true, releaseTableForTicket: async () => undefined }));
jest.mock("@/lib/open-shift", () => ({ shiftIdCovering: async () => "shift-1" }));
jest.mock("@/lib/settlement-hub-client", () => ({}));
jest.mock("@/lib/satellite-audit", () => ({ recordFbAudit: async () => undefined }));
jest.mock("@/lib/fiscal-context", () => ({ getAdminFiscalContext: async () => ({ fiscalRoute: "DIRECT" }) }));
jest.mock("@/lib/org-payment-methods", () => ({ fnbDeskPaymentMethods: () => ["CASH", "CARD"] }));
jest.mock("@era/satellite-kit", () => ({
  paymentMethodsSynced: () => false,
  listPaymentMethodsForSatellite: () => [],
}));
jest.mock("@/lib/ticket-line-amounts", () => ({ discountedLineAmounts: () => new Map() }));

const manager = {
  sub: "u1",
  login: "cashier",
  role: "FB_CASHIER",
  organizationId: "org-1",
  permissions: ["api:tickets.pay", "api:tickets.room_charge"],
};

describe("desktop pay ops", () => {
  beforeEach(() => {
    createPayment.mockReset();
    closeTicket.mockReset();
    createPayment.mockResolvedValue({ id: "pay-1", method: "CARD", amountAzn: 50 });
    closeTicket.mockResolvedValue({
      ticketId: "srv-t1",
      status: "CLOSED",
      fiscalRoute: "DIRECT",
      fiscalStatus: "NOT_CONFIGURED",
      fiscalReceiptId: null,
      fiscalReceiptNo: null,
      fiscalQr: null,
    });
  });

  it("records a card payment without card-number fields", async () => {
    const result = await applyDesktopPayOp({
      organizationId: "org-1",
      outletId: "out-1",
      session: manager,
      kind: "ticket.payment",
      payload: { clientTicketId: "t1", method: "CARD", amount: 50 },
      clientOpId: "op-pay",
    });
    expect(result?.ok).toBe(true);
    expect(createPayment).toHaveBeenCalledWith(
      "srv-t1",
      expect.objectContaining({ method: "CARD", amount: 50 }),
    );
    const sent = createPayment.mock.calls[0]?.[1] as Record<string, unknown>;
    expect(sent).not.toHaveProperty("pan");
    expect(sent).not.toHaveProperty("cardNumber");
  });

  it("closes a check when the cash register is not configured", async () => {
    const result = await applyDesktopPayOp({
      organizationId: "org-1",
      outletId: "out-1",
      session: manager,
      kind: "ticket.close",
      payload: { clientTicketId: "t1" },
      clientOpId: "op-close",
    });
    expect(result?.ok).toBe(true);
    if (result?.ok) expect(result.body.fiscalStatus).toBe("NOT_CONFIGURED");
  });

  it("refuses a room charge without a signature or paper checkbox", async () => {
    const result = await applyDesktopPayOp({
      organizationId: "org-1",
      outletId: "out-1",
      session: manager,
      kind: "ticket.roomCharge",
      payload: { clientTicketId: "t1", roomNumber: "201" },
      clientOpId: "op-room",
    });
    expect(result?.ok).toBe(false);
    if (result && !result.ok) expect(result.body.code).toBe("SIGNATURE_REQUIRED");
  });

  it("refuses closed-check refund without the refund right", async () => {
    const result = await applyDesktopPayOp({
      organizationId: "org-1",
      outletId: "out-1",
      session: { ...manager, permissions: ["api:tickets.pay"] },
      kind: "ticket.refund",
      payload: { clientTicketId: "t1", paymentId: "p1", managerPin: testManagerPin(), refundMethod: "CASH" },
      clientOpId: "op-ref",
    });
    expect(result?.ok).toBe(false);
    if (result && !result.ok) expect(result.status).toBe(403);
  });
});
