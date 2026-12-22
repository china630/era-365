const fiscalizeForSatellite = jest.fn();
const markWorkOrderPaid = jest.fn();

jest.mock("@era/satellite-kit", () => ({
  fiscalizeForSatellite: (...args: unknown[]) => fiscalizeForSatellite(...args),
  isFiscalPaymentMethod: (m: string) => m === "CASH" || m === "CARD",
  isFiscalSkipped: (o: unknown) =>
    Boolean(o && typeof o === "object" && "skipped" in o && (o as { skipped: boolean }).skipped),
}));

jest.mock("@/lib/request-organization", () => ({
  requestOrganizationId: () => "org-1",
}));

jest.mock("@/lib/work-order-lines", () => ({
  recalcWorkOrderTotals: jest.fn(),
}));

jest.mock("@/lib/work-order.service", () => ({
  findWorkOrderById: jest.fn(),
  markWorkOrderPaid: (...args: unknown[]) => markWorkOrderPaid(...args),
}));

jest.mock("../nest/bridge", () => ({
  enterAutoStaff: async () => true,
  autoNestSession: async () => ({ organizationId: "org-1" }),
  runWithAutoTenant: async (_session: unknown, fn: () => Promise<unknown>) => fn(),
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

import { findWorkOrderById } from "@/lib/work-order.service";
import { register } from "../nest/generated/work-orders__id_pay";
import { invokeRegistered } from "./nest-route";

describe("auto work-order pay fiscal metadata", () => {
  it("persists kit fiscalMetadata beside fiscalNumber", async () => {
    (findWorkOrderById as jest.Mock)
      .mockResolvedValueOnce({
        id: "wo-1",
        code: "WO-1",
        paidAt: null,
        laborAmount: 10,
        partsAmount: 5,
      })
      .mockResolvedValueOnce({
        id: "wo-1",
        code: "WO-1",
        paidAt: null,
        laborAmount: 10,
        partsAmount: 5,
      });
    fiscalizeForSatellite.mockResolvedValue({
      receiptId: "LONG-1",
      fiscalMetadata: {
        longId: "LONG-1",
        shortId: "S1",
        documentNumber: "2",
        intRef: "wo-1",
      },
    });
    markWorkOrderPaid.mockResolvedValue({ id: "wo-1", fiscalNumber: "LONG-1" });

    const res = await invokeRegistered(
      register,
      new Request("http://local/api/work-orders/wo-1/pay", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ paymentMethod: "CASH" }),
      }),
    );

    expect(res.status).toBe(200);
    expect(markWorkOrderPaid).toHaveBeenCalledWith(
      "wo-1",
      expect.objectContaining({
        fiscalNumber: "LONG-1",
        fiscalMetadata: {
          longId: "LONG-1",
          shortId: "S1",
          documentNumber: "2",
          intRef: "wo-1",
        },
      }),
    );
  });
});
