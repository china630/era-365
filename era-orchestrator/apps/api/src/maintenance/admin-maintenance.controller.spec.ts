import { ForbiddenException } from "@nestjs/common";
import { SuperAdminGuard } from "../common/guards/super-admin.guard";

describe("AdminMaintenanceController guards", () => {
  it("SuperAdminGuard denies non-super-admin", () => {
    const guard = new SuperAdminGuard();
    const ctx = {
      switchToHttp: () => ({
        getRequest: () => ({ user: { sub: "u1", isSuperAdmin: false } }),
      }),
    } as never;
    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });

  it("SuperAdminGuard allows platform super-admin", () => {
    const guard = new SuperAdminGuard();
    const ctx = {
      switchToHttp: () => ({
        getRequest: () => ({ user: { sub: "u1", isSuperAdmin: true } }),
      }),
    } as never;
    expect(guard.canActivate(ctx)).toBe(true);
  });
});