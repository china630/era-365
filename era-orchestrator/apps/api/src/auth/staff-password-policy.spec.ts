import { BadRequestException } from "@nestjs/common";
import { StaffCredentialClass, UserRole } from "@era365/database";
import {
  assertPlainPasswordForMembershipRole,
  assertPlainPasswordForStaffAccount,
  isComplexStaffPassword,
  isStaffPinLikePassword,
} from "./staff-password-policy";

describe("staff-password-policy", () => {
  it("treats 4–8 digit codes as PIN-like", () => {
    expect(isStaffPinLikePassword("1234")).toBe(true);
    expect(isStaffPinLikePassword("pass-1234")).toBe(false);
  });

  it("requires complex password for ADMIN", () => {
    expect(isComplexStaffPassword("long-enough-secret")).toBe(true);
    expect(() =>
      assertPlainPasswordForMembershipRole("1234", UserRole.ADMIN),
    ).toThrow(BadRequestException);
    expect(() =>
      assertPlainPasswordForMembershipRole("short1", UserRole.ADMIN),
    ).toThrow(BadRequestException);
  });

  it("allows PIN for USER membership role", () => {
    expect(() =>
      assertPlainPasswordForMembershipRole("1234", UserRole.USER),
    ).not.toThrow();
  });

  it("requires complex password for satellite MANAGER tier even when membership is USER", () => {
    expect(() =>
      assertPlainPasswordForStaffAccount({
        plain: "123456",
        membershipRoles: [UserRole.USER],
        staffCredentialClass: StaffCredentialClass.MANAGER,
      }),
    ).toThrow(BadRequestException);
    expect(() =>
      assertPlainPasswordForStaffAccount({
        plain: "Str0ngPass!",
        membershipRoles: [UserRole.USER],
        staffCredentialClass: StaffCredentialClass.MANAGER,
      }),
    ).not.toThrow();
  });
});