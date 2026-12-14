import { ForbiddenException } from "@nestjs/common";
import { UserRole } from "@era365/database";
import { OrganizationController } from "./organization.controller";

const ORG = "44444444-4444-4444-8444-444444444444";
const ACTOR = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const MEMBER = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

function controller() {
  const org = {
    listDeactivated: jest.fn().mockResolvedValue([]),
    listMemberHistory: jest.fn().mockResolvedValue([]),
    deactivateMember: jest.fn().mockResolvedValue({ ok: true }),
    restoreMember: jest.fn().mockResolvedValue({ ok: true, role: UserRole.USER }),
  };
  return { c: new OrganizationController(org as never), org };
}

const user = {
  sub: ACTOR,
  email: "owner@example.com",
  organizationId: ORG,
  role: UserRole.ADMIN,
};

describe("OrganizationController membership access", () => {
  it("scopes deactivate, restore, history, and the deactivated list to the JWT org", async () => {
    const { c, org } = controller();
    await c.listDeactivated(user as never);
    await c.memberHistory(user as never, MEMBER);
    await c.deactivateMember(user as never, MEMBER, { reason: "desk" });
    await c.restoreMember(user as never, MEMBER, {
      role: UserRole.ACCOUNTANT,
      organizationRoleCode: "ACCOUNTANT",
    });
    expect(org.listDeactivated).toHaveBeenCalledWith(ORG);
    expect(org.listMemberHistory).toHaveBeenCalledWith(ORG, MEMBER);
    expect(org.deactivateMember).toHaveBeenCalledWith(ORG, ACTOR, MEMBER, "desk");
    expect(org.restoreMember).toHaveBeenCalledWith(
      ORG,
      ACTOR,
      MEMBER,
      UserRole.ACCOUNTANT,
      "ACCOUNTANT",
    );
  });

  it("rejects a token with no organization", async () => {
    const { c } = controller();
    const bare = { ...user, organizationId: null };
    await expect(c.deactivateMember(bare as never, MEMBER, {})).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    await expect(c.listDeactivated(bare as never)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });
});
