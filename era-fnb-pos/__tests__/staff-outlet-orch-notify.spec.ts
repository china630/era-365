const listAssignedMock = jest.fn();
const maxRevMock = jest.fn();
jest.mock("@/lib/staff-outlet-access.service", () => ({
  listAssignedStaffOutletIds: (...args: unknown[]) => listAssignedMock(...args),
  maxStaffOutletFnbCpRevision: (...args: unknown[]) => maxRevMock(...args),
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
  syncStaffOutletAssignmentsToOrchestrator,
} from "@/lib/staff-outlet-orch-notify.service";

describe("staff-outlet-orch-notify", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    prismaMock.fnbSetting.findFirst.mockResolvedValue(null);
    prismaMock.fnbSetting.create.mockResolvedValue({});
    maxRevMock.mockResolvedValue(2);
  });

  it("pushes full assigned set with actor context and client revision", async () => {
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

    const result = await syncStaffOutletAssignmentsToOrchestrator("org-1", "s1", {
      actorEmploymentId: "actor-emp",
      fnbClientRevision: 2,
    });
    expect(result.ok).toBe(true);
    expect(replaceMock).toHaveBeenCalledWith(
      expect.objectContaining({
        outletCodes: ["TA1", "TA2"],
        primaryOutletCode: "TA1",
        actorEmploymentId: "actor-emp",
        clientFnbRevision: 2,
      }),
    );
    expect(replaceMock.mock.calls[0]?.[0]?.elevated).not.toBe(true);
  });

  it("marks pending with revision when orchestrator is unavailable", async () => {
    prismaMock.staffRoster.findFirst.mockResolvedValue({
      id: "s1",
      cpEmploymentId: "emp-1",
      outletId: "o1",
      organizationId: "org-1",
    });
    listAssignedMock.mockResolvedValue(["o1"]);
    prismaMock.outlet.findMany.mockResolvedValue([{ id: "o1", code: "TA1", active: true }]);
    replaceMock.mockRejectedValue(new Error("ORCHESTRATOR_UNAVAILABLE"));

    const result = await syncStaffOutletAssignmentsToOrchestrator("org-1", "s1", {
      elevated: true,
      fnbClientRevision: 5,
    });
    expect(result.ok).toBe(false);
    await markStaffOutletOrchestratorPending("org-1", "s1", 5);
    expect(prismaMock.fnbSetting.create).toHaveBeenCalled();
  });

  it("drops pending when orchestrator revision is newer", async () => {
    prismaMock.staffRoster.findFirst.mockResolvedValue({
      id: "s1",
      cpEmploymentId: "emp-1",
      outletId: "o1",
      organizationId: "org-1",
    });
    listAssignedMock.mockResolvedValue(["o1"]);
    prismaMock.outlet.findMany.mockResolvedValue([{ id: "o1", code: "TA1", active: true }]);
    replaceMock.mockRejectedValue(new Error("ORCH_REVISION_NEWER"));
    prismaMock.fnbSetting.findFirst.mockResolvedValue({
      id: "setting-1",
      valueJson: { entries: [{ staffId: "s1", fnbRevisionAtQueue: 2 }] },
    });
    prismaMock.fnbSetting.delete.mockResolvedValue({});

    const result = await syncStaffOutletAssignmentsToOrchestrator("org-1", "s1", {
      actorEmploymentId: "mgr-emp",
      fnbClientRevision: 2,
    });
    expect(result.skipped).toBe("ORCH_REVISION_NEWER");
    expect(prismaMock.fnbSetting.delete).toHaveBeenCalled();
  });

  it("does not queue pending on orchestrator 403", async () => {
    prismaMock.staffRoster.findFirst.mockResolvedValue({
      id: "s1",
      cpEmploymentId: "emp-1",
      outletId: "o1",
      organizationId: "org-1",
    });
    listAssignedMock.mockResolvedValue(["o1"]);
    prismaMock.outlet.findMany.mockResolvedValue([{ id: "o1", code: "TA1", active: true }]);
    replaceMock.mockRejectedValue(new Error("CP_STAFF_OUTLET_FORBIDDEN"));

    const result = await syncStaffOutletAssignmentsToOrchestrator("org-1", "s1", {
      actorEmploymentId: "actor-emp",
      fnbClientRevision: 2,
      preserveActorOnPending: true,
    });
    expect(result.authRefused).toBe(true);
    expect(prismaMock.fnbSetting.create).not.toHaveBeenCalled();
  });
});