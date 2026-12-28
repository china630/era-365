import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  listOrchestratorMemberships,
  mintStaffCpSessionTokens,
  resolveOrchestratorStaffUserIdByEmail,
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

  it("resolve-staff-email accepts orchestrator payload with userId", async () => {
    const userId = "00000000-0000-4000-8000-000000000042";
    const fetchImpl: typeof fetch = async () =>
      ({
        ok: true,
        json: async () => ({
          userId,
          email: "owner@example.com",
          sessionVersion: 3,
        }),
      }) as Response;
    const result = await resolveOrchestratorStaffUserIdByEmail(
      { controlPlaneBaseUrl: base, serviceToken: token, fetchImpl },
      "owner@example.com",
    );
    assert.deepEqual(result, { userId, sessionVersion: 3 });
  });

  it("resolve-staff-email still accepts legacy id field", async () => {
    const userId = "00000000-0000-4000-8000-000000000043";
    const fetchImpl: typeof fetch = async () =>
      ({
        ok: true,
        json: async () => ({ id: userId, sessionVersion: 0 }),
      }) as Response;
    const result = await resolveOrchestratorStaffUserIdByEmail(
      { controlPlaneBaseUrl: base, serviceToken: token, fetchImpl },
      "legacy@example.com",
    );
    assert.deepEqual(result, { userId, sessionVersion: 0 });
  });

  it("resolve-staff-email fails when userId and id are missing", async () => {
    const fetchImpl: typeof fetch = async () =>
      ({
        ok: true,
        json: async () => ({ email: "nobody@example.com", sessionVersion: 1 }),
      }) as Response;
    await assert.rejects(
      () =>
        resolveOrchestratorStaffUserIdByEmail(
          { controlPlaneBaseUrl: base, serviceToken: token, fetchImpl },
          "nobody@example.com",
        ),
      /resolve-staff-email missing userId/,
    );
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