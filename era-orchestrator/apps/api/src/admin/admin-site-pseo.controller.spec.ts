import { GUARDS_METADATA } from "@nestjs/common/constants";
import { AdminSitePseoController } from "./admin-site-pseo.controller";
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard";
import { PermissionsGuard } from "../common/guards/permissions.guard";
import { SuperAdminGuard } from "../common/guards/super-admin.guard";

describe("AdminSitePseoController", () => {
  it("requires JWT, Super Admin, and platform permission guards", () => {
    const guards = Reflect.getMetadata(GUARDS_METADATA, AdminSitePseoController) as unknown[];
    expect(guards).toEqual(
      expect.arrayContaining([JwtAuthGuard, SuperAdminGuard, PermissionsGuard]),
    );
  });

  it("forwards list filters to the service", async () => {
    const listAdmin = jest.fn().mockResolvedValue({ items: [] });
    const ctrl = new AdminSitePseoController({ listAdmin } as never);
    await ctrl.list("compare", "ru", "DRAFT", "mews");
    expect(listAdmin).toHaveBeenCalledWith({
      cluster: "compare",
      locale: "ru",
      status: "DRAFT",
      q: "mews",
    });
  });

  it("publishes through the status helper", async () => {
    const setStatus = jest.fn().mockResolvedValue({ status: "PUBLISHED" });
    const ctrl = new AdminSitePseoController({ setStatus } as never);
    await ctrl.publish("id-1");
    expect(setStatus).toHaveBeenCalledWith("id-1", "PUBLISHED");
  });
});
