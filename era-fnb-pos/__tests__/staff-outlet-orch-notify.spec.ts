const listAssignedMock = jest.fn();
jest.mock("@/lib/staff-outlet-access.service", () => ({
  listAssignedStaffOutletIds: (...args: unknown[]) => listAssignedMock(...args),
}));

const replaceMock = jest.fn();
jest.mock("@/lib/cp-fnb-staff-outlet.client", () => ({
  replaceStaffOutletsOnCp: (...args: unknown[]) => replaceMock(...args),
}));

const prismaMock = {
  staffRoster: { findFirst: jest.fn() },
  outlet: { findMany: jest.fn() },
  fnbSetting: {
    findFirst: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  },
};
jest.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

import {
  markStaffOutletOrchestratorPending,
  syncStaffOutletAssignmentsToOrchestratorQuiet,
} from "@/lib/staff-outlet-orch-notify.service";

describe("staff-outlet-orch-notify", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    prismaMock.fnbSetting.findFirst.mockResolvedValue(null);
    prismaMock.fnbSetting.create.mockResolvedValue({});
  });

  it("pushes full assigned set including disabled outlets", async () => {
    prismaMock.staffRoster.findFirst.mockResolvedValue({
      id: "s1",
      cpEmploymentId: "emp-1",
      outletId: "o1",
      organizationId: "org-1",
    });
    listAssignedMock.mockResolvedValue(["o1", "o2"]);
    prismaMock.outlet.findMany.mockResolvedValue([
      { id: "o1", code: "TA1", active: true },
      { id: "o2", code: "TA2", active: false },
    ]);
    replaceMock.mockResolvedValue(undefined);

    const result = await syncStaffOutletAssignmentsToOrchestratorQuiet("org-1", "s1");
    expect(result.ok).toBe(true);
    expect(replaceMock).toHaveBeenCalledWith(
      expect.objectContaining({
        outletCodes: ["TA1", "TA2"],
        primaryOutletCode: "TA1",
        elevated: true,
      }),
    );
  });

  it("marks pending when orchestrator is unavailable", async () => {
    prismaMock.staffRoster.findFirst.mockResolvedValue({
      id: "s1",
      cpEmploymentId: "emp-1",
      outletId: "o1",
      organizationId: "org-1",
    });
    listAssignedMock.mockResolvedValue(["o1"]);
    prismaMock.outlet.findMany.mockResolvedValue([{ id: "o1", code: "TA1", active: true }]);
    replaceMock.mockRejectedValue(new Error("ORCHESTRATOR_UNAVAILABLE"));

    const result = await syncStaffOutletAssignmentsToOrchestratorQuiet("org-1", "s1");
    expect(result.ok).toBe(false);
    await markStaffOutletOrchestratorPending("org-1", "s1");
    expect(prismaMock.fnbSetting.create).toHaveBeenCalled();
  });
});