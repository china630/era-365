import { releaseDueGroupHolds } from "@/domain/planning/group-hold.service";
import { recordClinicAudit } from "@/lib/satellite-audit";
import { prisma } from "@/lib/prisma";

jest.mock("@/lib/prisma", () => ({
  prisma: {
    groupHold: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
    },
  },
}));

jest.mock("@/lib/request-organization", () => ({
  requestOrganizationId: () => "org-1",
}));

jest.mock("@/lib/satellite-audit", () => ({
  recordClinicAudit: jest.fn(async () => undefined),
}));

const due = new Date("2026-10-16T03:00:00.000Z");

function activeRow() {
  return {
    id: "hold-1",
    groupCode: "GRP-1",
    dateFrom: new Date("2026-10-16T00:00:00.000Z"),
    dateTo: new Date("2026-10-18T00:00:00.000Z"),
    windowsJson: [{ startMinute: 9 * 60, endMinute: 12 * 60 }],
    scope: "ALL_PROCEDURES" as const,
    procedureTypeIds: [],
    resourceIds: [],
    mode: "FULL_BLOCK" as const,
    reserveCount: null,
    autoReleaseHours: 2,
    status: "ACTIVE" as const,
  };
}

describe("group hold auto-release", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("releases a due hold once and audits it", async () => {
    const row = activeRow();
    (prisma.groupHold.findMany as jest.Mock)
      .mockResolvedValueOnce([row])
      .mockResolvedValueOnce([]);
    (prisma.groupHold.findFirst as jest.Mock).mockResolvedValue(row);
    (prisma.groupHold.update as jest.Mock).mockResolvedValue({ ...row, status: "RELEASED" });

    await expect(releaseDueGroupHolds(due)).resolves.toBe(1);
    await expect(releaseDueGroupHolds(due)).resolves.toBe(0);

    expect(prisma.groupHold.update).toHaveBeenCalledTimes(1);
    expect(recordClinicAudit).toHaveBeenCalledTimes(1);
    expect(recordClinicAudit).toHaveBeenCalledWith(
      { userId: null },
      "GroupHold",
      "hold-1",
      "RELEASE",
      expect.objectContaining({ groupCode: "GRP-1", auto: true }),
    );
  });

  it("leaves a hold that is not yet due", async () => {
    (prisma.groupHold.findMany as jest.Mock).mockResolvedValue([activeRow()]);
    const early = new Date("2026-10-16T02:00:00.000Z");
    await expect(releaseDueGroupHolds(early)).resolves.toBe(0);
    expect(prisma.groupHold.update).not.toHaveBeenCalled();
    expect(recordClinicAudit).not.toHaveBeenCalled();
  });
});
