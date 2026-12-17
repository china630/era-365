import { HttpException } from "@nestjs/common";
import { PackageAssignError } from "@/domain/sanatorium/package-assign.service";

jest.mock("@era/satellite-kit/nest", () => ({
  SatelliteStaffSessionGuard: class SatelliteStaffSessionGuard {},
  SATELLITE_STAFF_SESSION: Symbol("staff"),
}));

import { CLINIC_SESSION } from "../nest/native/clinic-api.guard";

jest.mock("@/lib/api-utils", () => {
  const actual = jest.requireActual<typeof import("@/lib/api-utils")>("@/lib/api-utils");
  return {
    ...actual,
    requireClinicPermission: jest.fn().mockResolvedValue(null),
  };
});

jest.mock("@/lib/auth/clinic-data-scope", () => ({
  assertEpisodeDataScope: jest.fn().mockResolvedValue(null),
}));

jest.mock("@/lib/satellite-audit", () => ({
  recordClinicAudit: jest.fn(),
}));

jest.mock("@/domain/sanatorium/package-assign-commit.service", () => ({
  commitPackageAssign: jest.fn(),
}));

import { commitPackageAssign } from "@/domain/sanatorium/package-assign-commit.service";
import { SanatoriumEpisodesIdPackageAssignCommitController } from "../nest/native/controllers/sanatorium_episodes__id_package-assign_commit.controller";

const commit = commitPackageAssign as jest.Mock;

describe("package-assign/commit QUOTA_REMAINING body", () => {
  it("returns packageAssignErrorBody with quotaLines, name, and remaining", async () => {
    commit.mockRejectedValue(
      new PackageAssignError(
        "Use package remaining before a paid extra",
        "QUOTA_REMAINING",
        409,
        [],
        [
          {
            procedureCode: "SVC-MASSAGE",
            procedureName: "Massage",
            quotaCode: "SVC-MASSAGE",
            remaining: 2,
            quotaTotal: 72,
          },
        ],
      ),
    );
    const controller = new SanatoriumEpisodesIdPackageAssignCommitController();
    const req = {
      params: { id: "ep-1" },
      body: {
        lines: [],
        extras: { lines: [{ procedureCode: "SVC-MASSAGE", qty: 1 }] },
      },
      [CLINIC_SESSION]: { organizationId: "org-1", sub: "user-1" },
    };
    await expect(controller.post_0(req as never)).rejects.toBeInstanceOf(HttpException);
    try {
      await controller.post_0(req as never);
    } catch (err) {
      const body = (err as HttpException).getResponse() as Record<string, unknown>;
      expect((err as HttpException).getStatus()).toBe(409);
      expect(body).toMatchObject({
        code: "QUOTA_REMAINING",
        procedureCode: "SVC-MASSAGE",
        procedureName: "Massage",
        remaining: 2,
        quotaTotal: 72,
      });
      expect(body.quotaLines).toEqual([
        expect.objectContaining({
          procedureName: "Massage",
          remaining: 2,
          quotaTotal: 72,
        }),
      ]);
    }
  });
});
