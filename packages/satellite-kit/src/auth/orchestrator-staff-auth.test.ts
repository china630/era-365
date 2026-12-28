import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  listOrchestratorMemberships,
  mintStaffCpSessionTokens,
  switchOrchestratorOrganization,
  verifyStaffCredentialsWithOrchestrator,
} from "./orchestrator-staff-auth";

describe("orchestrator-staff-auth client", () => {
  const base = "http://127.0.0.1:4000";
  const token = "svc-token";

  it("posts verify-credentials with service bearer", async () => {
    let seenUrl = "";
    const fetchImpl: typeof fetch = async (input, init) => {
      seenUrl = String(input);
      assert.equal((init?.headers as Record<string, string>)?.Authorization, "Bearer svc-token");
      return {
        ok: true,
        json: async () => ({
          userId: "00000000-0000-4000-8000-000000000001",
          email: "a@example.com",
          sessionVersion: 1,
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
    };
    await verifyStaffCredentialsWithOrchestrator(
      { controlPlaneBaseUrl: base, serviceToken: token, fetchImpl },
      { email: "a@example.com", password: "secret" },
    );
    assert.equal(seenUrl, `${base}/internal/v1/auth/verify-credentials`);
  });

  it("lists memberships with user bearer", async () => {
    let seenAuth = "";
    const fetchImpl: typeof fetch = async (_input, init) => {
      seenAuth = (init?.headers as Record<string, string>)?.Authorization ?? "";
      return { ok: true, json: async () => [] } as Response;
    };
    await listOrchestratorMemberships({
      controlPlaneBaseUrl: base,
      serviceToken: token,
      accessToken: "user-jwt",
      fetchImpl,
    });
    assert.equal(seenAuth, "Bearer user-jwt");
  });

  it("mint-staff-cp-session posts user and organization", async () => {
    let body = "";
    const fetchImpl = (async (_input, init) => {
      body = String(init?.body ?? "");
      return {
        ok: true,
        json: async () => ({
          accessToken: "cp-access",
          refreshToken: "cp-refresh",
        }),
      };
    }) as typeof fetch;
    const result = await mintStaffCpSessionTokens({
      controlPlaneBaseUrl: base,
      serviceToken: token,
      userId: "00000000-0000-4000-8000-000000000001",
      organizationId: "00000000-0000-4000-8000-000000000099",
      fetchImpl,
    });
    assert.equal(result?.accessToken, "cp-access");
    assert.deepEqual(JSON.parse(body), {
      userId: "00000000-0000-4000-8000-000000000001",
      organizationId: "00000000-0000-4000-8000-000000000099",
    });
  });

  it("switch-organization sends organizationId", async () => {
    const orgId = "00000000-0000-4000-8000-000000000099";
    let body = "";
    const fetchImpl = async () =>
      ({
        ok: true,
        json: async () => ({
          accessToken: "new",
          claims: { organizationId: orgId },
        }),
      }) as Response;
    await switchOrchestratorOrganization({
      controlPlaneBaseUrl: base,
      serviceToken: token,
      accessToken: "old",
      organizationId: orgId,
      fetchImpl: (async (_input, init) => {
        body = String(init?.body ?? "");
        return fetchImpl();
      }) as typeof fetch,
    });
    assert.equal(body, JSON.stringify({ organizationId: orgId }));
  });
});