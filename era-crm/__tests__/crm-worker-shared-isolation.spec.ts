/**
 * SHARED: one failing org must not block other pool members on the same tick.
 */
const ORG_A = "11111111-1111-4111-8111-111111111111";
const ORG_B = "22222222-2222-4222-8222-222222222222";

const runtimeTopo = { deploymentTopology: "DEDICATED" as "DEDICATED" | "SHARED" };

let tenantOrg = "";

jest.mock("@era/satellite-kit/tenancy/boot", () => ({
  resolveSatelliteOrganizationId: () => ({
    organizationId: String(process.env.ERA_SATELLITE_ORGANIZATION_ID ?? "").trim(),
  }),
  clearProcessOrganizationBind: jest.fn(),
  resetOrganizationBindForTests: jest.fn(),
  SatelliteOrganizationUnboundError: class SatelliteOrganizationUnboundError extends Error {},
}));

jest.mock("@era/satellite-kit", () => ({
  auditMutation: jest.fn(),
  publishToOrchestratorGateway: jest.fn(),
  enterSatelliteTenant: jest.fn(),
  resolveSatelliteTenantOrgId: jest.fn(),
  runWithSatelliteTenant: jest.fn(
    async (ctx: { organizationId: string }, fn: () => Promise<unknown>) => {
      tenantOrg = ctx.organizationId;
      return await fn();
    },
  ),
  satelliteRuntimeConfig: () => ({ deploymentTopology: runtimeTopo.deploymentTopology }),
  listCronOrganizationIds: jest.fn(async (fetch?: () => Promise<string[]>) => {
    if (!fetch) return [];
    return [...new Set((await fetch()).filter(Boolean))];
  }),
  fetchPoolOrganizationIdsFromOrch: jest.fn(async () => [ORG_A, ORG_B]),
}));

jest.mock("@/lib/prisma", () => ({
  prisma: {
    inboundEvent: { findMany: jest.fn(), updateMany: jest.fn() },
    integrationOutbox: { findMany: jest.fn(), updateMany: jest.fn() },
    integrationConnection: { findMany: jest.fn(), update: jest.fn(), findUnique: jest.fn() },
    task: { findMany: jest.fn() },
  },
}));

import { prisma } from "@/lib/prisma";
import { resetCrmWorkerOrganizationListCacheForTests } from "@/lib/integrations/worker-tenant";
import { processInboundBatch } from "@/lib/integrations/inbound.worker";
import { processOutboxBatch } from "@/lib/integrations/outbox.worker";
import { renewExpiringOAuthTokens } from "@/lib/integrations/oauth-google-ms.service";

jest.mock("@/lib/integrations/oauth-google-ms.service", () => ({
  renewExpiringOAuthTokens: jest.fn(async () => 0),
}));

jest.mock("@/lib/integrations/calendar-sync.service", () => ({
  syncOpenTasksToCalendars: jest.fn(async () => 0),
}));

import * as emailPoller from "@/lib/integrations/email.poller";
import { runOauthRenewTick } from "@/lib/integrations/oauth-renew.worker";
import { resetCrmIntegrationsKekMemoryForTests } from "@/lib/integrations/crm-kek";
import { resetIntegrationWorkerReadinessForTests } from "@/lib/integrations/worker-readiness";
beforeEach(() => {
  tenantOrg = "";
  runtimeTopo.deploymentTopology = "SHARED";
  resetCrmWorkerOrganizationListCacheForTests();
  resetCrmIntegrationsKekMemoryForTests();
  resetIntegrationWorkerReadinessForTests();
  process.env.CRM_INTEGRATIONS_KEK = Buffer.alloc(32).toString("base64");
  jest.clearAllMocks();
  const kit = jest.requireMock("@era/satellite-kit") as {
    runWithSatelliteTenant: jest.Mock;
  };
  kit.runWithSatelliteTenant.mockImplementation(
    async (ctx: { organizationId: string }, fn: () => Promise<unknown>) => {
      tenantOrg = ctx.organizationId;
      return await fn();
    },
  );
  (prisma.inboundEvent.findMany as jest.Mock).mockImplementation(async () => {
    if (tenantOrg === ORG_A) throw new Error("inbound org A db failure");
    return [];
  });
  (prisma.inboundEvent.updateMany as jest.Mock).mockResolvedValue({ count: 0 });
  (prisma.integrationOutbox.findMany as jest.Mock).mockImplementation(async () => {
    if (tenantOrg === ORG_A) throw new Error("outbox org A db failure");
    return [];
  });
  (prisma.integrationOutbox.updateMany as jest.Mock).mockResolvedValue({ count: 0 });
  (renewExpiringOAuthTokens as jest.Mock).mockImplementation(async () => {
    if (tenantOrg === ORG_A) throw new Error("oauth org A failure");
    return 1;
  });
});

describe("SHARED worker per-organization isolation", () => {
  it("inbound continues to org B when org A throws", async () => {
    const errSpy = jest.spyOn(console, "error").mockImplementation(() => undefined);
    await processInboundBatch();
    expect(tenantOrg).toBe(ORG_B);
    expect(prisma.inboundEvent.findMany).toHaveBeenCalled();
    expect(errSpy).toHaveBeenCalled();
    errSpy.mockRestore();
  });

  it("outbox continues to org B when org A throws", async () => {
    const errSpy = jest.spyOn(console, "error").mockImplementation(() => undefined);
    await processOutboxBatch();
    expect(tenantOrg).toBe(ORG_B);
    expect(prisma.integrationOutbox.findMany).toHaveBeenCalled();
    errSpy.mockRestore();
  });

  it("email poller continues to org B when org A throws", async () => {
    const visited: string[] = [];
    const kit = jest.requireMock("@era/satellite-kit") as {
      runWithSatelliteTenant: jest.Mock;
    };
    kit.runWithSatelliteTenant.mockImplementation(
      async (ctx: { organizationId: string }, fn: () => Promise<unknown>) => {
        visited.push(ctx.organizationId);
        tenantOrg = ctx.organizationId;
        if (ctx.organizationId === ORG_A) throw new Error("email org A failure");
        return await fn();
      },
    );
    const errSpy = jest.spyOn(console, "error").mockImplementation(() => undefined);
    const tick = await emailPoller.runEmailPollerTick();
    expect(tick).toBe("ran");
    expect(visited).toEqual([ORG_A, ORG_B]);
    expect(errSpy).toHaveBeenCalled();
    errSpy.mockRestore();
  });

  it("oauth-renew continues to org B when org A throws", async () => {
    const errSpy = jest.spyOn(console, "error").mockImplementation(() => undefined);
    const tick = await runOauthRenewTick();
    expect(tick).toBe("ran");
    expect(renewExpiringOAuthTokens).toHaveBeenCalledTimes(2);
    expect(tenantOrg).toBe(ORG_B);
    errSpy.mockRestore();
  });
});

describe("DEDICATED worker errors propagate", () => {
  beforeEach(() => {
    runtimeTopo.deploymentTopology = "DEDICATED";
    process.env.ERA_SATELLITE_ORGANIZATION_ID = ORG_A;
    resetCrmWorkerOrganizationListCacheForTests();
    const kit = jest.requireMock("@era/satellite-kit") as {
      runWithSatelliteTenant: jest.Mock;
    };
    kit.runWithSatelliteTenant.mockImplementation(
      async (ctx: { organizationId: string }, fn: () => Promise<unknown>) => {
        tenantOrg = ctx.organizationId;
        return await fn();
      },
    );
  });

  afterEach(() => {
    delete process.env.ERA_SATELLITE_ORGANIZATION_ID;
  });

  it("processInboundBatch rethrows for the bound org", async () => {
    await expect(processInboundBatch()).rejects.toThrow("inbound org A db failure");
  });

  it("processOutboxBatch rethrows for the bound org", async () => {
    await expect(processOutboxBatch()).rejects.toThrow("outbox org A db failure");
  });
});