import { UnauthorizedException } from "@nestjs/common";
import { UserRole } from "@era365/database";
import { assertOrchestratorPortalLoginAttempt } from "./orchestrator-portal-login";

describe("orchestrator-portal-login", () => {
  it("rejects login alias + PIN for frontline USER", () => {
    expect(() =>
      assertOrchestratorPortalLoginAttempt({
        identifier: "nurse1",
        password: "1234",
        membershipRole: UserRole.USER,
      }),
    ).toThrow(UnauthorizedException);
  });

  it("allows email + complex password for ADMIN", () => {
    expect(() =>
      assertOrchestratorPortalLoginAttempt({
        identifier: "admin@example.com",
        password: "Str0ngPass!",
        membershipRole: UserRole.ADMIN,
      }),
    ).not.toThrow();
  });

  it("rejects email + PIN for ADMIN", () => {
    expect(() =>
      assertOrchestratorPortalLoginAttempt({
        identifier: "admin@example.com",
        password: "1234",
        membershipRole: UserRole.ADMIN,
      }),
    ).toThrow(UnauthorizedException);
  });
});