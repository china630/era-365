const refundForSatelliteRouted = jest.fn();

jest.mock("@era/satellite-kit", () => ({
  refundForSatelliteRouted: (...args: unknown[]) => refundForSatelliteRouted(...args),
  isFiscalSkipped: (o: unknown) =>
    Boolean(o && typeof o === "object" && "skipped" in o && (o as { skipped: boolean }).skipped),
  isFiscalPaymentMethod: (m: string) =>
    ["cash", "card", "CASH", "CARD"].includes(m.trim()),
}));

import { refundPaidRetailReceiptFiscal } from "@/lib/retail-fiscal-return";

describe("retail fiscal return", () => {
  beforeEach(() => {
    refundForSatelliteRouted.mockReset();
  });

  it("passes stored metadata and original lines into kit refund", async () => {
    refundForSatelliteRouted.mockResolvedValue({
      receiptId: "REF-1",
      fiscalMetadata: {
        longId: "REF-1",
        shortId: "RS1",
        documentNumber: "11",
        intRef: "return:r-1",
      },
    });

    const result = await refundPaidRetailReceiptFiscal({
      organizationId: "org-1",
      original: {
        id: "r-1",
        amountNet: 18,
        paymentMethod: "CASH",
        fiscalNumber: "LONG-1",
        fiscalMetadata: {
          longId: "LONG-1",
          shortId: "S1",
          documentNumber: "10",
          intRef: "r-1",
        },
        reservationId: null,
        roomNumber: null,
        registerId: "reg-1",
        outlet: { code: "MAIN" },
        shift: { fiscalDeviceId: "kkm-1", bankTerminalId: null },
        lines: [
          {
            lineStatus: "ACTIVE",
            plu: "SKU-1",
            barcode: null,
            description: "Milk",
            qty: 2,
            unitPrice: 9,
          },
        ],
      },
    });

    expect(refundForSatelliteRouted).toHaveBeenCalledWith(
      expect.objectContaining({
        originalReceiptId: "LONG-1",
        fiscalMetadata: expect.objectContaining({
          longId: "LONG-1",
          documentNumber: "10",
          intRef: "r-1",
        }),
        lines: [
          expect.objectContaining({
            sku: "SKU-1",
            name: "Milk",
            qty: 2,
            unitPrice: 9,
          }),
        ],
      }),
    );
    expect(result.fiscalNumber).toBe("REF-1");
    expect(result.fiscalMetadata).toEqual({
      longId: "REF-1",
      shortId: "RS1",
      documentNumber: "11",
      intRef: "return:r-1",
    });
  });

  it("skips kit refund when the original sale was not fiscalized", async () => {
    const result = await refundPaidRetailReceiptFiscal({
      organizationId: "org-1",
      original: {
        id: "r-2",
        amountNet: 5,
        paymentMethod: "CASH",
        fiscalNumber: null,
        fiscalMetadata: null,
        reservationId: null,
        roomNumber: null,
        registerId: "reg-1",
        outlet: { code: "MAIN" },
        shift: { fiscalDeviceId: null, bankTerminalId: null },
        lines: [],
      },
    });
    expect(refundForSatelliteRouted).not.toHaveBeenCalled();
    expect(result.fiscalNumber).toBeNull();
  });
});
