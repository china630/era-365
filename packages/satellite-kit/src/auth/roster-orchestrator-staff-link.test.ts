import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  resolveLinkedStaffUserByCpEmployment,
  rosterPinSessionPrincipal,
  verifyRosterPinWithOrchestrator,
} from "./roster-orchestrator-staff-link";

describe("roster-orchestrator-staff-link", () => {
  it("resolves linked user by cpEmploymentId", async () => {
    const prisma = {
      user: {
        findFirst: async () => ({
          id: "local-1",
          login: "alim-2005",
          controlPlaneUserId: "cp-uuid",
        }),
      },
    };
    const row = await resolveLinkedStaffUserByCpEmployment(
      prisma,
      "org-1",
      "emp-cp",
    );
    assert.equal(row?.login, "alim-2005");
  });

  it("session principal uses roster id as sub and staff login for verify", () => {
    const principal = rosterPinSessionPrincipal({
      rosterStaffId: "roster-1",
      rosterStaffCode: "C37116E6",
      linkedUser: {
        id: "local-1",
        login: "alim-2005",
        controlPlaneUserId: "cp-uuid",
      },
    });
    assert.equal(principal.sessionSub, "roster-1");
    assert.equal(principal.sessionLogin, "alim-2005");
  });

  it("verifyRosterPinWithOrchestrator uses login identifier only", async () => {
    let capturedIdentifier = "";
    const client = {
      controlPlaneBaseUrl: "http://127.0.0.1:4000",
      serviceToken: "token",
      fetchImpl: (async (_input, init) => {
        const body = JSON.parse(String(init?.body)) as { identifier?: string };
        capturedIdentifier = body.identifier ?? "";
        return {
          ok: true,
          json: async () => ({
            userId: "550e8400-e29b-41d4-a716-446655440099",
            email: "a@example.com",
            sessionVersion: 0,
            memberships: [],
            active: {
              organizationId: null,
              role: null,
              roles: [],
              isOwner: false,
              permissions: [],
              financeRole: null,
            },
          }),
        } as Response;
      }) as typeof fetch,
    };
    const ok = await verifyRosterPinWithOrchestrator({
      client,
      organizationId: "770e8400-e29b-41d4-a716-446655440002",
      linkedUser: { id: "local-1", login: "alim-2005", controlPlaneUserId: "cp-uuid" },
      pin: "482917", // secrets-scan:allow test fixture staff PIN
    });
    assert.equal(ok, true);
    assert.equal(capturedIdentifier, "alim-2005");
    assert.notEqual(capturedIdentifier, "C37116E6");
  });

  it("verifyRosterPinWithOrchestrator fails when no linked login", async () => {
    const ok = await verifyRosterPinWithOrchestrator({
      client: { controlPlaneBaseUrl: "http://x", serviceToken: "t" },
      organizationId: "org-1",
      linkedUser: null,
      pin: "482917", // secrets-scan:allow test fixture staff PIN
    });
    assert.equal(ok, false);
  });
});