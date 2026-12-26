import { PERMISSIONS } from "@/lib/auth/permissions";

const assertLeadInScope = jest.fn().mockResolvedValue(undefined);
const assertOrphanRecordAccess = jest.fn();

jest.mock("@/lib/integrations/lead-scope", () => ({
  assertLeadInScope: (...args: unknown[]) => assertLeadInScope(...args),
  assertOrphanRecordAccess: (...args: unknown[]) => assertOrphanRecordAccess(...args),
  resolveLeadScopeFromGrants: jest.requireActual<typeof import("@/lib/integrations/lead-scope")>(
    "@/lib/integrations/lead-scope",
  ).resolveLeadScopeFromGrants,
}));

import { assertConversationInStaffScope } from "@/lib/integrations/conversation-scope";

const session = (permissions: string[]) =>
  ({
    sub: "user-a",
    organizationId: "org-1",
    permissions,
    isOwner: false,
  }) as never;

describe("assertConversationInStaffScope", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    assertOrphanRecordAccess.mockImplementation(() => {
      throw new Error("orphan_denied");
    });
  });

  it("delegates to assertLeadInScope when conversation has leadId", async () => {
    await assertConversationInStaffScope({
      organizationId: "org-1",
      userId: "user-a",
      conversation: { leadId: "lead-1", assigneeId: null },
      session: session([PERMISSIONS.LEADS_READ]),
    });
    expect(assertLeadInScope).toHaveBeenCalledWith(
      expect.objectContaining({ leadId: "lead-1", userId: "user-a" }),
    );
    expect(assertOrphanRecordAccess).not.toHaveBeenCalled();
  });

  it("delegates to assertOrphanRecordAccess when conversation has no lead", async () => {
    await expect(
      assertConversationInStaffScope({
        organizationId: "org-1",
        userId: "user-b",
        conversation: { leadId: null, assigneeId: "user-a" },
        session: session([PERMISSIONS.LEADS_READ]),
      }),
    ).rejects.toThrow("orphan_denied");
    expect(assertOrphanRecordAccess).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: "user-b",
        assigneeOrUserId: "user-a",
      }),
    );
    expect(assertLeadInScope).not.toHaveBeenCalled();
  });
});