import { UnauthorizedException } from "@nestjs/common";
import { AuthService } from "../auth/auth.service";
import { MembershipController } from "./membership.controller";

describe("membership visibility isolation", () => {
  const userA = "00000000-0000-4000-8000-000000000001";
  const orgB = "00000000-0000-4000-8000-000000000099";

  function controllerWithAuth(auth: AuthService) {
    return new MembershipController(auth);
  }

  it("listMemberships returns only rows for the bearer subject", async () => {
    const listMemberships = jest.fn().mockResolvedValue([
      { organizationId: "org-a", organizationName: "A" },
    ]);
    const auth = {
      verifyAccessToken: jest.fn().mockResolvedValue({ sub: userA }),
      listMemberships,
      switchOrganization: jest.fn(),
      setHomeOrganization: jest.fn(),
    } as unknown as AuthService;
    const ctl = controllerWithAuth(auth);
    const rows = await ctl.list("Bearer access");
    expect(listMemberships).toHaveBeenCalledWith(userA);
    expect(rows).toHaveLength(1);
  });

  it("switchOrganization denies org without membership", async () => {
    const auth = {
      verifyAccessToken: jest.fn().mockResolvedValue({ sub: userA }),
      listMemberships: jest.fn(),
      switchOrganization: jest
        .fn()
        .mockRejectedValue(new UnauthorizedException("Organization access denied")),
      setHomeOrganization: jest.fn(),
    } as unknown as AuthService;
    const ctl = controllerWithAuth(auth);
    await expect(
      ctl.switchOrg("Bearer access", { organizationId: orgB }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
});