import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  resolveStaffUserForWorkforceDeactivate,
  StaffProvisionDeactivateAmbiguousError,
} from "./staff-provision-deactivate-target";

const ORG = "org-1";
const CP = "cp-employment-1";

describe("resolveStaffUserForWorkforceDeactivate", () => {
  it("falls back to cpEmploymentId when satelliteUserId is stale", async () => {
    const prisma = {
      user: {
        findFirst: async () => null,
        findMany: async () => [{ id: "new-user-id" }],
      },
    };
    const row = await resolveStaffUserForWorkforceDeactivate(prisma, {
      satelliteUserId: "legacy-cuid",
      cpEmploymentId: CP,
      organizationId: ORG,
    });
    assert.equal(row?.id, "new-user-id");
  });

  it("uses satelliteUserId when still present", async () => {
    const prisma = {
      user: {
        findFirst: async () => ({ id: "by-id" }),
        findMany: async () => {
          throw new Error("findMany should not run");
        },
      },
    };
    const row = await resolveStaffUserForWorkforceDeactivate(prisma, {
      satelliteUserId: "by-id",
      cpEmploymentId: CP,
      organizationId: ORG,
    });
    assert.equal(row?.id, "by-id");
  });

  it("throws when cpEmploymentId matches multiple rows", async () => {
    const prisma = {
      user: {
        findFirst: async () => null,
        findMany: async () => [{ id: "a" }, { id: "b" }],
      },
    };
    await assert.rejects(
      () =>
        resolveStaffUserForWorkforceDeactivate(prisma, {
          cpEmploymentId: CP,
          organizationId: ORG,
        }),
      StaffProvisionDeactivateAmbiguousError,
    );
  });
});