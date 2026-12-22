import { prescribeDiagnosticsExtras } from "@/domain/sanatorium/diagnostics-extras.service";

jest.mock("@/lib/prisma", () => ({
  prisma: {
    clinicalEpisode: { findUnique: jest.fn() },
    diagnosticService: { findFirst: jest.fn() },
    programInstance: { findFirst: jest.fn() },
    programTemplateBlockMember: { findMany: jest.fn() },
    programTemplateProcedure: { findMany: jest.fn() },
    procedureOrder: { count: jest.fn(), findMany: jest.fn() },
    labOrderItem: { count: jest.fn() },
    visitServiceLine: { count: jest.fn() },
    episodeCareDoctor: { findFirst: jest.fn() },
  },
}));

jest.mock("@/lib/request-organization", () => ({
  requestOrganizationId: () => "org-1",
}));

jest.mock("@/domain/settings/settings.service", () => ({
  getClinicSettings: jest.fn().mockResolvedValue({ noShowBurnsQuota: true }),
}));

jest.mock("@/domain/sanatorium/episode-care-team.service", () => ({
  resolveEpisodePrescriberId: jest.fn().mockResolvedValue("prac-1"),
}));

jest.mock("@/domain/sanatorium/entitlement-charge.service", () => ({
  resolveEntitlementCharge: jest.fn().mockResolvedValue({ amountNet: 12, priceMissing: false }),
}));

jest.mock("@/domain/sanatorium/lane-gates", () => ({
  laneDenial: jest.fn().mockResolvedValue(null),
}));

jest.mock("@/domain/lab/lab-order-write.service", () => ({
  createLabOrderWithItems: jest.fn().mockResolvedValue({ id: "lab-1" }),
}));

jest.mock("@/domain/visit/paid-visit-entitlement.service", () => ({
  maybeApplyPaidVisitWindow: jest.fn().mockResolvedValue(null),
  consumePaidVisitWindow: jest.fn(),
  createPaidVisitEntitlementForVisit: jest.fn(),
  revokePaidVisitEntitlementForVisit: jest.fn(),
}));

import { prisma } from "@/lib/prisma";
import { createLabOrderWithItems } from "@/domain/lab/lab-order-write.service";

const db = prisma as unknown as {
  clinicalEpisode: { findUnique: jest.Mock };
  diagnosticService: { findFirst: jest.Mock };
  programInstance: { findFirst: jest.Mock };
  programTemplateBlockMember: { findMany: jest.Mock };
  programTemplateProcedure: { findMany: jest.Mock };
  procedureOrder: { count: jest.Mock; findMany: jest.Mock };
  labOrderItem: { count: jest.Mock };
  visitServiceLine: { count: jest.Mock };
};

const createLab = createLabOrderWithItems as jest.Mock;

function stubEpisode() {
  db.clinicalEpisode.findUnique.mockResolvedValue({
    id: "ep-1",
    status: "OPEN",
    patientRefId: "pat-1",
    patientRef: { sex: "FEMALE" },
    patientOrigin: "IN_HOUSE",
    reservationId: null,
    roomNumber: null,
  });
  db.diagnosticService.findFirst.mockResolvedValue({
    code: "LAB-CBC",
    serviceCode: "LAB-CBC",
    kind: "lab",
    titleAz: "Qan",
    titleRu: "Кровь",
    titleEn: "Blood",
  });
  db.programTemplateBlockMember.findMany.mockResolvedValue([]);
  db.programTemplateProcedure.findMany.mockResolvedValue([]);
  db.labOrderItem.count.mockResolvedValue(0);
  db.visitServiceLine.count.mockResolvedValue(0);
  db.procedureOrder.count.mockResolvedValue(0);
  db.procedureOrder.findMany.mockResolvedValue([]);
}

describe("prescribeDiagnosticsExtras quota preflight", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    stubEpisode();
  });

  it("blocks a paid lab while the pinned block still has burn remaining", async () => {
    db.programInstance.findFirst.mockResolvedValue({
      id: "inst-1",
      templateId: "tpl-1",
      entitlementSnapshot: {
        version: 1,
        templateId: "tpl-1",
        code: "PKG",
        procedures: [
          {
            procedureCode: "LAB_BLOCK",
            procedureName: "Labs",
            quotaTotal: 2,
            assignMode: "MANUAL",
            fulfillment: "LAB_ORDER",
            fulfillmentExplicit: true,
            quotaBasis: "PER_STAY",
            requiresDoctor: false,
          },
        ],
        knots: [],
        members: [{ blockCode: "LAB_BLOCK", procedureCode: "LAB-CBC" }],
      },
      procedureLines: [{ procedureCode: "LAB_BLOCK", quotaTotal: 2 }],
    });
    db.labOrderItem.count.mockResolvedValue(0);
    await expect(
      prescribeDiagnosticsExtras("ep-1", [{ serviceCode: "LAB-CBC", qty: 1 }]),
    ).rejects.toMatchObject({
      code: "QUOTA_REMAINING",
      quota: [
        expect.objectContaining({
          procedureCode: "LAB-CBC",
          procedureName: "Qan",
          quotaCode: "LAB_BLOCK",
          remaining: 2,
          quotaTotal: 2,
        }),
      ],
    });
    expect(createLab).not.toHaveBeenCalled();
  });

  it("allows a paid extra when OPEN SCHEDULED seats already fill a procedure quota", async () => {
    db.diagnosticService.findFirst.mockResolvedValue({
      code: "SVC-MASSAGE",
      serviceCode: "SVC-MASSAGE",
      kind: "lab",
      titleAz: "Masaj",
      titleRu: "Массаж",
      titleEn: "Massage",
    });
    db.programInstance.findFirst.mockResolvedValue({
      id: "inst-1",
      templateId: "tpl-1",
      entitlementSnapshot: null,
      procedureLines: [{ procedureCode: "SVC-MASSAGE", quotaTotal: 4 }],
    });
    db.programTemplateProcedure.findMany.mockResolvedValue([
      { procedureCode: "SVC-MASSAGE", fulfillment: "PROCEDURE_ORDER" },
    ]);
    db.procedureOrder.count.mockResolvedValue(0);
    db.procedureOrder.findMany.mockResolvedValue([
      { status: "SCHEDULED" },
      { status: "SCHEDULED" },
      { status: "SCHEDULED" },
      { status: "SCHEDULED" },
    ]);
    await expect(
      prescribeDiagnosticsExtras("ep-1", [{ serviceCode: "SVC-MASSAGE", qty: 1 }]),
    ).resolves.toEqual({ labOrderIds: ["lab-1"], visitIds: [] });
    expect(createLab).toHaveBeenCalled();
  });
});
