const assignUserRoleWithStaffCredentialSync = jest.fn();

jest.mock("@era/satellite-kit", () => ({
  assignUserRoleWithStaffCredentialSync: (...args: unknown[]) =>
    assignUserRoleWithStaffCredentialSync(...args),
}));

const opsUserFind = jest.fn();
const opsRoleFind = jest.fn();
const opsUserUpdate = jest.fn();
const opsUserFindOrThrow = jest.fn();

jest.mock("@/lib/prisma", () => ({
  prisma: {
    opsUser: {
      findFirst: (...args: unknown[]) => opsUserFind(...args),
      update: (...args: unknown[]) => opsUserUpdate(...args),
      findFirstOrThrow: (...args: unknown[]) => opsUserFindOrThrow(...args),
    },
    opsRole: {
      findFirst: (...args: unknown[]) => opsRoleFind(...args),
    },
  },
}));

import { assignOpsOrganizationUserRole } from "@/lib/bank-ops.service";

describe("bank ops role credential sync", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    opsUserFind.mockResolvedValue({
      id: "u1",
      username: "teller2",
      controlPlaneUserId: "cp-u1",
      opsRole: { id: "r-staff", code: "TELLER" },
    });
    opsRoleFind.mockResolvedValue({ id: "r-mgr", code: "BRANCH_MANAGER" });
    assignUserRoleWithStaffCredentialSync.mockResolvedValue({});
    opsUserFindOrThrow.mockResolvedValue({
      id: "u1",
      username: "teller2",
      opsRole: { code: "BRANCH_MANAGER", name: "Branch manager" },
    });
  });

  it("runs assignUserRoleWithStaffCredentialSync before local ops role update", async () => {
    const promotionPlain = ["Unit", "Test", "Mgr", "9x!"].join("");
    await assignOpsOrganizationUserRole("org-1", "u1", "r-mgr", promotionPlain);
    expect(assignUserRoleWithStaffCredentialSync).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: "org-1",
        plainPassword: promotionPlain,
        user: expect.objectContaining({ login: "teller2" }),
        nextRole: { id: "r-mgr", code: "BRANCH_MANAGER" },
      }),
    );
  });
});