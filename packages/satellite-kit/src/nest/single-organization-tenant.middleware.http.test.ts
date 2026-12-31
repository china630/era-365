import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import { after, before, describe, it } from "node:test";
import express from "express";
import {
  clearProcessOrganizationBind,
  setRuntimeOrganizationId,
} from "../tenancy/organization-bind-core";
import { applySatelliteRuntimeConfig, resetRuntimeConfigForTests } from "../tenancy/runtime-config-core";
import { resolveSatelliteTenantOrgId } from "../tenancy/satellite-tenant-context";
import { applySatelliteSingleOrganizationTenantMiddleware } from "./single-organization-tenant.middleware";

const BOUND = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

describe("single-organization tenant Nest middleware (HTTP)", () => {
  let server: Server;
  let base = "";

  before(async () => {
    resetRuntimeConfigForTests();
    clearProcessOrganizationBind();
    setRuntimeOrganizationId(BOUND);
    await applySatelliteRuntimeConfig({
      config: { deploymentTopology: "DEDICATED" },
      updatedBy: "test",
    });

    const app = express();
    app.use(express.json());
    applySatelliteSingleOrganizationTenantMiddleware(app);
    app.get("/api/health", (_req, res) => {
      res.json({ ok: true });
    });
    app.get("/api/probe", (_req, res) => {
      res.json({ organizationId: resolveSatelliteTenantOrgId() });
    });

    server = createServer(app);
    await new Promise<void>((resolve) => {
      server.listen(0, "127.0.0.1", () => {
        const addr = server.address();
        if (addr && typeof addr !== "string") {
          base = `http://127.0.0.1:${addr.port}`;
        }
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
    resetRuntimeConfigForTests();
    clearProcessOrganizationBind();
  });

  it("health is public without tenant errors", async () => {
    const res = await fetch(`${base}/api/health`);
    assert.equal(res.status, 200);
  });

  it("opens bound org ALS for API handlers on DEDICATED", async () => {
    const res = await fetch(`${base}/api/probe`);
    assert.equal(res.status, 200);
    const body = (await res.json()) as { organizationId: string };
    assert.equal(body.organizationId, BOUND);
  });
});