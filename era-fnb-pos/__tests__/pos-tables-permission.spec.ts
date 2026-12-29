import { PERMISSIONS, rolePermissionsForEdition, waiterPermissions } from "@/lib/auth/permissions";
import { sessionHasFnbPermission } from "@/lib/auth/permission-check";

describe("tables API permission contract", () => {
  it("FB_MANAGER may TABLES_MANAGE; waiter may not", () => {
    expect(rolePermissionsForEdition("FB_MANAGER", "fnb")).toContain(PERMISSIONS.TABLES_MANAGE);
    const waiter = {
      login: "w",
      role: "FB_WAITER",
      permissions: waiterPermissions("fnb"),
    };
    expect(sessionHasFnbPermission(waiter, PERMISSIONS.TABLES_MANAGE)).toBe(false);
  });
});