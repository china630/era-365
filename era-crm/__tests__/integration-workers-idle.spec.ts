import { randomBytes } from "node:crypto";
import os from "node:os";
import path from "node:path";
import { encryptSecretsJson } from "@era/integrations-kit";

const runtimeTopo = { deploymentTopology: "DEDICATED" as "DEDICATED" | "SHARED" | "ONPREM" };

jest.mock("@era/satellite-kit", () => ({
  auditMutation: jest.fn(),
  publishToOrchestratorGateway: jest.fn(),
  enterSatelliteTenant: jest.fn(),
  resolveSatelliteTenantOrgId: jest.fn(),
  runWithSatelliteTenant: jest.fn(
    async (_ctx: unknown, fn: () => Promise<unknown>) => await fn(),
  ),
  satelliteRuntimeConfig: () => ({ deploymentTopology: runtimeTopo.deploymentTopology }),
  listCronOrganizationIds: jest.fn(async (fetch?: () => Promise<string[]>) => {
    if (!fetch) return [];
    const fromOrch = await fetch();
    return [
      ...new Set(
        (fromOrch ?? [])
          .map((s) => (typeof s === "string" ? s.trim() : ""))
          .filter(Boolean),
      ),
    ];
  }),
  fetchPoolOrganizationIdsFromOrch: jest.fn(async () => []),
}));
import {
  clearProcessOrganizationBind,
  resetOrganizationBindForTests,
} from "@era/satellite-kit/tenancy/boot";

import { prisma } from "@/lib/prisma";
import { resetCrmIntegrationsKekMemoryForTests } from "@/lib/integrations/crm-kek";
import { runEmailPollerTick } from "@/lib/integrations/email.poller";
import { runInboundWorkerTick } from "@/lib/integrations/inbound.worker";
import { runOauthRenewTick } from "@/lib/integrations/oauth-renew.worker";
import { runOutboxWorkerTick } from "@/lib/integrations/outbox.worker";
import { resetIntegrationWorkerReadinessForTests } from "@/lib/integrations/worker-readiness";
import { resetCrmWorkerOrganizationListCacheForTests } from "@/lib/integrations/worker-tenant";
jest.mock("@/lib/prisma", () => ({
  prisma: {
    inboundEvent: { findMany: jest.fn() },
    integrationOutbox: { findMany: jest.fn() },
    integrationConnection: { findMany: jest.fn() },
    task: { findMany: jest.fn() },
  },
}));

const ORG_ID = "11111111-1111-4111-8111-111111111111";

const saved = {
  org: process.env.ERA_SATELLITE_ORGANIZATION_ID,
  bank: process.env.ERA_BANK_ORGANIZATION_ID,
  organization: process.env.ORGANIZATION_ID,
  kek: process.env.CRM_INTEGRATIONS_KEK,
  bindFile: process.env.ERA_ORG_BIND_FILE,
};

function findManyMocks(): jest.Mock[] {
  return [
    prisma.inboundEvent.findMany as jest.Mock,
    prisma.integrationOutbox.findMany as jest.Mock,
    prisma.integrationConnection.findMany as jest.Mock,
    prisma.task.findMany as jest.Mock,
  ];
}

async function tickAll(): Promise<Array<"idle" | "ran">> {
  return Promise.all([
    runInboundWorkerTick(),
    runOutboxWorkerTick(),
    runEmailPollerTick(),
    runOauthRenewTick(),
  ]);
}

beforeEach(() => {
  process.env.ERA_ORG_BIND_FILE = path.join(os.tmpdir(), `era-crm-no-bind-${process.pid}.json`);
  resetOrganizationBindForTests();
  clearProcessOrganizationBind();
  resetCrmIntegrationsKekMemoryForTests();
  delete process.env.CRM_INTEGRATIONS_KEK;
  runtimeTopo.deploymentTopology = "DEDICATED";
  resetCrmWorkerOrganizationListCacheForTests();
  resetIntegrationWorkerReadinessForTests();
  for (const fn of findManyMocks()) {
    fn.mockReset();
    fn.mockResolvedValue([]);
  }
});

afterAll(() => {
  resetOrganizationBindForTests();
  resetCrmIntegrationsKekMemoryForTests();
  runtimeTopo.deploymentTopology = "DEDICATED";
  resetIntegrationWorkerReadinessForTests();
  const restore = (key: string, value: string | undefined) => {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  };
  restore("ERA_SATELLITE_ORGANIZATION_ID", saved.org);
  restore("ERA_BANK_ORGANIZATION_ID", saved.bank);
  restore("ORGANIZATION_ID", saved.organization);
  restore("CRM_INTEGRATIONS_KEK", saved.kek);
  restore("ERA_ORG_BIND_FILE", saved.bindFile);
});

describe("CRM integration workers when the process is not configured", () => {
  it("idles every tick with one warning when DEDICATED org is unbound", async () => {
    runtimeTopo.deploymentTopology = "DEDICATED";
    process.env.CRM_INTEGRATIONS_KEK = randomBytes(32).toString("base64");
    const warn = jest.spyOn(console, "warn").mockImplementation(() => undefined);
    const error = jest.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      const first = await tickAll();
      const second = await tickAll();
      expect(first).toEqual(["idle", "idle", "idle", "idle"]);
      expect(second).toEqual(["idle", "idle", "idle", "idle"]);
      const messages = warn.mock.calls.map((call) => String(call[0]));
      const idleWarnings = messages.filter((line) => line.includes("[crm-workers]"));
      expect(idleWarnings).toHaveLength(1);
      expect(idleWarnings[0]).toContain("ERA_SATELLITE_ORGANIZATION_ID is unset");
      expect(error).not.toHaveBeenCalled();
      for (const fn of findManyMocks()) expect(fn).not.toHaveBeenCalled();
    } finally {
      warn.mockRestore();
      error.mockRestore();
    }
  });

  it("idles with one warning when the KEK is missing and keeps crypto fail-closed", async () => {
    runtimeTopo.deploymentTopology = "DEDICATED";
    process.env.ERA_SATELLITE_ORGANIZATION_ID = ORG_ID;
    const warn = jest.spyOn(console, "warn").mockImplementation(() => undefined);
    const error = jest.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      const first = await tickAll();
      const second = await tickAll();
      expect(first).toEqual(["idle", "idle", "idle", "idle"]);
      expect(second).toEqual(["idle", "idle", "idle", "idle"]);
      const idleWarnings = warn.mock.calls
        .map((call) => String(call[0]))
        .filter((line) => line.includes("[crm-workers]"));
      expect(idleWarnings).toHaveLength(1);
      expect(idleWarnings[0]).toContain(
        "CRM_INTEGRATIONS_KEK missing in env and crm_system_config (fail-closed)",
      );
      expect(error).not.toHaveBeenCalled();
      for (const fn of findManyMocks()) expect(fn).not.toHaveBeenCalled();
      expect(() => encryptSecretsJson({ token: "not-a-real-secret" })).toThrow(
        /CRM_INTEGRATIONS_KEK is required \(fail-closed/,
      );
    } finally {
      warn.mockRestore();
      error.mockRestore();
    }
  });

  it("polls when DEDICATED org is bound and the KEK is configured", async () => {
    runtimeTopo.deploymentTopology = "DEDICATED";
    process.env.ERA_SATELLITE_ORGANIZATION_ID = ORG_ID;
    process.env.CRM_INTEGRATIONS_KEK = randomBytes(32).toString("base64");
    const warn = jest.spyOn(console, "warn").mockImplementation(() => undefined);
    try {
      const result = await tickAll();
      expect(result).toEqual(["ran", "ran", "ran", "ran"]);
      expect(prisma.inboundEvent.findMany).toHaveBeenCalled();
      expect(prisma.integrationOutbox.findMany).toHaveBeenCalled();
      expect(prisma.integrationConnection.findMany).toHaveBeenCalled();
      const idleWarnings = warn.mock.calls
        .map((call) => String(call[0]))
        .filter((line) => line.includes("[crm-workers]"));
      expect(idleWarnings).toHaveLength(0);
    } finally {
      warn.mockRestore();
    }
  });

  it("polls per-org in SHARED when KEK is set and orchestrator pool lists orgs", async () => {
    runtimeTopo.deploymentTopology = "SHARED";
    clearProcessOrganizationBind();
    process.env.CRM_INTEGRATIONS_KEK = randomBytes(32).toString("base64");
    const kit = jest.requireMock("@era/satellite-kit") as {
      fetchPoolOrganizationIdsFromOrch: jest.Mock;
    };
    kit.fetchPoolOrganizationIdsFromOrch.mockResolvedValue([ORG_ID]);
    const warn = jest.spyOn(console, "warn").mockImplementation(() => undefined);
    try {
      const result = await tickAll();
      expect(result).toEqual(["ran", "ran", "ran", "ran"]);
      expect(prisma.integrationOutbox.findMany).toHaveBeenCalled();
      const idleWarnings = warn.mock.calls
        .map((call) => String(call[0]))
        .filter((line) => line.includes("[crm-workers]"));
      expect(idleWarnings).toHaveLength(0);
    } finally {
      warn.mockRestore();
      kit.fetchPoolOrganizationIdsFromOrch.mockResolvedValue([]);
    }
  });

  it("idles in SHARED when pool registry fails or returns no orgs", async () => {
    runtimeTopo.deploymentTopology = "SHARED";
    clearProcessOrganizationBind();
    resetCrmWorkerOrganizationListCacheForTests();
    process.env.CRM_INTEGRATIONS_KEK = randomBytes(32).toString("base64");
    const kit = jest.requireMock("@era/satellite-kit") as {
      fetchPoolOrganizationIdsFromOrch: jest.Mock;
    };
    kit.fetchPoolOrganizationIdsFromOrch.mockRejectedValueOnce(new Error("orch down"));
    const warn = jest.spyOn(console, "warn").mockImplementation(() => undefined);
    try {
      const first = await tickAll();
      expect(first).toEqual(["idle", "idle", "idle", "idle"]);
      expect(prisma.integrationOutbox.findMany).not.toHaveBeenCalled();
      resetCrmWorkerOrganizationListCacheForTests();
      kit.fetchPoolOrganizationIdsFromOrch.mockResolvedValueOnce([]);
      const second = await tickAll();
      expect(second).toEqual(["idle", "idle", "idle", "idle"]);
    } finally {
      warn.mockRestore();
      kit.fetchPoolOrganizationIdsFromOrch.mockResolvedValue([]);
    }
  });
});