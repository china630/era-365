import {
  resolveStaffIdentifierKind,
  staffAliasKindsToTry,
} from "./staff-identifier.util";

describe("staff-identifier.util", () => {
  it("treats short numeric logins as LOGIN not PHONE", () => {
    expect(resolveStaffIdentifierKind("123456")).toBe("LOGIN");
    expect(staffAliasKindsToTry("123456")).toEqual(["LOGIN", "PHONE"]);
  });

  it("treats + prefix and long digit strings as PHONE", () => {
    expect(resolveStaffIdentifierKind("+994501234567")).toBe("PHONE");
    expect(resolveStaffIdentifierKind("994501234567")).toBe("PHONE");
  });
});