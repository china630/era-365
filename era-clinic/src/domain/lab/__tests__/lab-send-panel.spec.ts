const prismaMock: {
  patientRef: { findFirst: jest.Mock };
  labOrderItem: { findFirst: jest.Mock };
  labRawResult: { findMany: jest.Mock; update?: jest.Mock };
  labResult: { findUnique: jest.Mock; create: jest.Mock };
  labOrder: { findFirst: jest.Mock; update: jest.Mock };
  satelliteAuditLog: { findFirst: jest.Mock };
  $transaction: jest.Mock;
} = {
  patientRef: { findFirst: jest.fn() },
  labOrderItem: { findFirst: jest.fn() },
  labRawResult: { findMany: jest.fn() },
  labResult: { findUnique: jest.fn(), create: jest.fn() },
  labOrder: { findFirst: jest.fn(), update: jest.fn() },
  satelliteAuditLog: { findFirst: jest.fn() },
  $transaction: jest.fn(async (fn: (tx: unknown) => Promise<unknown>) => fn(prismaMock)),
};

jest.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
jest.mock("@/lib/satellite-audit", () => ({ recordClinicAudit: jest.fn() }));
jest.mock("@/domain/patient/patient-ref-code", () => ({
  normalizePatientRefLookup: (r: string) => r,
}));
jest.mock("@/domain/lab/lab-order-pay-gate", () => ({
  labAwaitingPaymentDenied: () => null,
}));

import { sendLabPanelsForPatient, sendPatientPanelResults } from "@/domain/lab/lab-send-panel.service";
import { applyRawToItem, syncOrderStatusAfterResults } from "@/domain/lab/lab-apply-raw.service";

jest.mock("@/domain/lab/lab-apply-raw.service", () => ({
  applyRawToItem: jest.fn(),
  syncOrderStatusAfterResults: jest.fn(),
}));

describe("lab send panel", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    prismaMock.satelliteAuditLog.findFirst.mockResolvedValue(null);
    prismaMock.patientRef.findFirst.mockResolvedValue({ id: "p1" });
    (applyRawToItem as jest.Mock).mockResolvedValue({ outcome: "created", labResultId: "lr-1" });
    (syncOrderStatusAfterResults as jest.Mock).mockResolvedValue("IN_PROGRESS");
  });

  it("sendPatientPanelResults returns 409 when panel incomplete without allowPartial", async () => {
    prismaMock.labOrderItem.findFirst.mockResolvedValue({
      id: "item-1",
      organizationId: "org-1",
      labOrderId: "ord-1",
      results: [],
      diagnosticService: { analytes: [{ code: "WBC" }, { code: "RBC" }] },
      labOrder: { patientRefId: "p1", status: "IN_PROGRESS" },
    });
    prismaMock.labRawResult.findMany.mockResolvedValue([
      {
        id: "raw-wbc",
        organizationId: "org-1",
        patientRefId: "p1",
        analyteCode: "WBC",
        deviceCode: "WBC",
        distState: "AWAITING_SEND",
        valueNorm: "5",
        valueRaw: "5",
        unitRaw: null,
        source: "INSTRUMENT",
        lisDeviceId: null,
        enteredByUserId: null,
        observedAt: new Date(),
        supersededAt: null,
        labResultId: null,
      },
    ]);

    await expect(
      sendPatientPanelResults({
        organizationId: "org-1",
        patientRefId: "p1",
        idempotencyKey: "send-idem-1",
        allowPartial: false,
        items: [{ labOrderItemId: "item-1", rawResultIds: ["raw-wbc"] }],
        actorUserId: "u1",
      }),
    ).rejects.toMatchObject({ status: 409, code: "PARTIAL_REQUIRES_CONFIRM" });
  });

  it("sendLabPanelsForPatient rejects rows missing from patient-scoped query", async () => {
    prismaMock.labOrderItem.findFirst.mockResolvedValue({
      id: "item-1",
      organizationId: "org-1",
      labOrderId: "ord-1",
      results: [],
      diagnosticService: { analytes: [{ code: "WBC" }] },
      labOrder: { patientRefId: "p1", status: "IN_PROGRESS" },
    });
    prismaMock.labRawResult.findMany.mockResolvedValue([]);

    const res = await sendLabPanelsForPatient({
      organizationId: "org-1",
      ref: "P-000001",
      actorUserId: "u1",
      body: {
        idempotencyKey: "send-idem-2",
        allowPartial: true,
        items: [{ labOrderItemId: "item-1", rawResultIds: ["raw-other-patient"] }],
      },
    });
    expect(res.rejected[0]?.reason).toBe("RAW_NOT_FOUND");
  });

  it("sendPatientPanelResults creates LabResult for full panel send", async () => {
    prismaMock.labOrderItem.findFirst.mockResolvedValue({
      id: "item-1",
      organizationId: "org-1",
      labOrderId: "ord-1",
      results: [],
      diagnosticService: { analytes: [{ code: "WBC" }] },
      labOrder: { patientRefId: "p1", status: "ORDERED" },
    });
    prismaMock.labRawResult.findMany.mockResolvedValue([
      {
        id: "raw-wbc",
        organizationId: "org-1",
        patientRefId: "p1",
        analyteCode: "WBC",
        deviceCode: "WBC",
        distState: "AWAITING_SEND",
        valueNorm: "5",
        valueRaw: "5",
        unitRaw: null,
        source: "INSTRUMENT",
        lisDeviceId: null,
        enteredByUserId: null,
        observedAt: new Date(),
        supersededAt: null,
        labResultId: null,
      },
    ]);
    prismaMock.labOrder.findFirst.mockResolvedValue({
      id: "ord-1",
      status: "ORDERED",
      resultJson: null,
      items: [
        {
          diagnosticService: { analytes: [{ code: "WBC" }] },
          results: [{ code: "WBC", value: "5", flag: "NORMAL" }],
        },
      ],
    });

    const res = await sendPatientPanelResults({
      organizationId: "org-1",
      patientRefId: "p1",
      idempotencyKey: "send-idem-3",
      allowPartial: false,
      items: [{ labOrderItemId: "item-1", rawResultIds: ["raw-wbc"] }],
      actorUserId: "u1",
    });

    expect(res.sent).toEqual([{ labOrderItemId: "item-1", codes: ["WBC"] }]);
    expect(applyRawToItem).toHaveBeenCalled();
    expect(syncOrderStatusAfterResults).toHaveBeenCalledWith("ord-1");
  });
});