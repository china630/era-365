const saleForSatelliteRouted = jest.fn();
const voidForSatelliteRouted = jest.fn();

jest.mock("@/lib/prisma", () => ({
  prisma: {
    clinicReceipt: {
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    clinicShift: { findUnique: jest.fn() },
    visit: { update: jest.fn() },
  },
}));

jest.mock("@/domain/cashier/cashier-bill.service", () => ({
  buildUnifiedBill: jest.fn(),
}));

jest.mock("@/lib/billing-router", () => ({
  postClinicHotelLines: jest.fn(),
}));

jest.mock("@/lib/org-payment-methods", () => ({
  assertClinicPaymentMethodAllowed: jest.fn(),
}));

jest.mock("@/lib/satellite-audit", () => ({
  recordClinicAudit: jest.fn(),
}));

jest.mock("@/domain/visit/paid-visit-entitlement.service", () => ({
  createPaidVisitEntitlementForVisit: jest.fn(),
  revokePaidVisitEntitlementForVisit: jest.fn(),
}));

jest.mock("@era/satellite-kit", () => ({
  saleForSatelliteRouted: (...args: unknown[]) => saleForSatelliteRouted(...args),
  voidForSatelliteRouted: (...args: unknown[]) => voidForSatelliteRouted(...args),
  isFiscalSkipped: (o: unknown) =>
    Boolean(o && typeof o === "object" && "skipped" in o && (o as { skipped: boolean }).skipped),
  resolveSatelliteTenantOrgId: () => "org-1",
}));

import { prisma } from "@/lib/prisma";
import { buildUnifiedBill } from "@/domain/cashier/cashier-bill.service";
import { settleVisitBill, voidReceipt } from "@/domain/cashier/cashier-settle.service";

const mockedPrisma = prisma as unknown as {
  clinicReceipt: {
    findFirst: jest.Mock;
    findUnique: jest.Mock;
    create: jest.Mock;
    update: jest.Mock;
  };
  clinicShift: { findUnique: jest.Mock };
  visit: { update: jest.Mock };
};

describe("clinic cashier fiscal metadata", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedPrisma.clinicShift.findUnique.mockResolvedValue({
      id: "shift-1",
      status: "OPEN",
      fiscalDeviceId: "kkm-1",
      bankTerminalId: null,
    });
  });

  it("stores kit fiscalMetadata on local settle", async () => {
    (buildUnifiedBill as jest.Mock).mockResolvedValue({
      visitId: "visit-1",
      patientRefId: "p-1",
      channel: "LOCAL",
      alreadyPaid: false,
      amountGross: 20,
      discountAmount: 0,
      lines: [
        {
          serviceCode: "CONS",
          description: "Consult",
          amount: 20,
          discountAmount: 0,
          sourceType: "VISIT_LINE",
          sourceId: "vl-1",
        },
      ],
    });
    mockedPrisma.clinicReceipt.create.mockResolvedValue({ id: "rcpt-1" });
    saleForSatelliteRouted.mockResolvedValue({
      receiptId: "LONG-1",
      qrPayload: "QR",
      driver: "mock",
      fiscalMetadata: {
        longId: "LONG-1",
        shortId: "S1",
        documentNumber: "3",
        intRef: "rcpt-1",
      },
    });
    mockedPrisma.clinicReceipt.update.mockResolvedValue({ id: "rcpt-1", status: "PAID" });
    mockedPrisma.visit.update.mockResolvedValue({});

    await settleVisitBill({
      visitId: "visit-1",
      shiftId: "shift-1",
      payments: [{ method: "CASH", amount: 20 }],
    });

    expect(mockedPrisma.clinicReceipt.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          fiscalReceiptId: "LONG-1",
          fiscalMetadata: {
            longId: "LONG-1",
            shortId: "S1",
            documentNumber: "3",
            intRef: "rcpt-1",
          },
        }),
      }),
    );
  });

  it("void passes stored metadata and receipt lines", async () => {
    mockedPrisma.clinicReceipt.findUnique.mockResolvedValue({
      id: "rcpt-1",
      status: "PAID",
      channel: "LOCAL",
      amountNet: 20,
      fiscalReceiptId: "LONG-1",
      fiscalMetadata: {
        longId: "LONG-1",
        shortId: "S1",
        documentNumber: "3",
        intRef: "rcpt-1",
      },
      visitId: "visit-1",
      lines: [
        {
          serviceCode: "CONS",
          description: "Consult",
          amount: 20,
          discountAmount: 0,
        },
      ],
      payments: [],
    });
    voidForSatelliteRouted.mockResolvedValue({ receiptId: "VOID-1" });
    mockedPrisma.clinicReceipt.update.mockResolvedValue({ id: "rcpt-1", status: "VOID" });
    mockedPrisma.visit.update.mockResolvedValue({});

    await voidReceipt({ receiptId: "rcpt-1", reason: "cashier error" });

    expect(voidForSatelliteRouted).toHaveBeenCalledWith(
      expect.objectContaining({
        receiptId: "LONG-1",
        fiscalMetadata: expect.objectContaining({
          longId: "LONG-1",
          documentNumber: "3",
          intRef: "rcpt-1",
        }),
        lines: [
          expect.objectContaining({
            sku: "CONS",
            name: "Consult",
            qty: 1,
            unitPrice: 20,
          }),
        ],
      }),
    );
  });
});
