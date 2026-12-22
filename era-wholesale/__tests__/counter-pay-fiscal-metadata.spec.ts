const fiscalizeForSatellite = jest.fn();
const settleCounterOrderPaid = jest.fn();

jest.mock("@era/satellite-kit", () => ({
  fiscalizeForSatellite: (...args: unknown[]) => fiscalizeForSatellite(...args),
  isFiscalPaymentMethod: (m: string) => m === "CASH" || m === "CARD",
  isFiscalSkipped: (o: unknown) =>
    Boolean(o && typeof o === "object" && "skipped" in o && (o as { skipped: boolean }).skipped),
}));

jest.mock("@/lib/request-organization", () => ({
  requestOrganizationId: () => "org-1",
}));

jest.mock("@/lib/b2b-order.service", () => ({
  findB2BOrderById: jest.fn(),
  settleCounterOrderPaid: (...args: unknown[]) => settleCounterOrderPaid(...args),
}));

jest.mock("@/lib/dispatch-satellite-event", () => ({
  dispatchSatelliteEvent: jest.fn(),
}));

jest.mock("../nest/bridge", () => ({
  enterWholesaleStaff: async () => true,
  wholesaleNestSession: async () => ({ organizationId: "org-1" }),
  runWithWholesaleTenant: async (_session: unknown, fn: () => Promise<unknown>) => fn(),
  runWithNestHttp: async (_req: unknown, fn: () => Promise<unknown>) => fn(),
  sendJson: (res: { status: (code: number) => { json: (data: unknown) => void } }, data: unknown, status = 200) => {
    res.status(status).json(data);
  },
  sendRouteError: async (res: { status: (code: number) => { json: (data: unknown) => void } }, err: unknown) => {
    const message = err instanceof Error ? err.message : "error";
    res.status(500).json({ error: message });
  },
  sendWebResponse: async () => undefined,
  nestHeader: () => null,
}));

import { findB2BOrderById } from "@/lib/b2b-order.service";
import { register } from "../nest/generated/orders__id_pay";
import { invokeRegistered } from "./nest-route";

describe("wholesale counter pay fiscal metadata", () => {
  it("persists kit fiscalMetadata beside fiscalNumber", async () => {
    (findB2BOrderById as jest.Mock).mockResolvedValue({
      id: "ord-1",
      channel: "COUNTER",
      paidAt: null,
      amountNet: 12,
    });
    fiscalizeForSatellite.mockResolvedValue({
      receiptId: "LONG-1",
      fiscalMetadata: {
        longId: "LONG-1",
        shortId: "S1",
        documentNumber: "2",
        intRef: "ord-1",
      },
    });
    settleCounterOrderPaid.mockResolvedValue({
      id: "ord-1",
      buyerCounterpartyId: "buyer-1",
      lineCount: 1,
      fiscalNumber: "LONG-1",
    });

    const res = await invokeRegistered(
      register,
      new Request("http://local/api/orders/ord-1/pay", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ paymentMethod: "CASH" }),
      }),
    );

    expect(res.status).toBe(200);
    expect(settleCounterOrderPaid).toHaveBeenCalledWith(
      "ord-1",
      "CASH",
      "LONG-1",
      {
        longId: "LONG-1",
        shortId: "S1",
        documentNumber: "2",
        intRef: "ord-1",
      },
    );
  });
});
