import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import {
  clearProcessOrganizationBind,
  resetOrganizationBindForTests,
  setRuntimeOrganizationId,
} from "./organization-bind-core";
import { resetRuntimeConfigForTests, satelliteRuntimeConfig } from "./runtime-config-core";
import { getRuntimeConfigMemory, setRuntimeConfigMemory } from "./runtime-config-memory";
import {
  enterSingleOrganizationTenantIfNeeded,
  isSharedDeploymentTopology,
  isSingleOrganizationDeployment,
  resolveSingleOrganizationIdOrThrow,
  runInSingleOrganizationTenant,
} from "./single-organization-tenant";
import {
  getSatelliteTenantContext,
  resolveSatelliteTenantOrgId,
  runWithSatelliteTenant,
} from "./satellite-tenant-context";

const BOUND = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ALS_ORG = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

describe("single-organization tenant (PR15)", () => {
  const prevRuntimeFile = process.env.ERA_RUNTIME_CONFIG_FILE;

  afterEach(() => {
    resetOrganizationBindForTests();
    clearProcessOrganizationBind();
    resetRuntimeConfigForTests();
    if (prevRuntimeFile === undefined) delete process.env.ERA_RUNTIME_CONFIG_FILE;
    else process.env.ERA_RUNTIME_CONFIG_FILE = prevRuntimeFile;
  });

  beforeEach(() => {
    delete process.env.ERA_RUNTIME_CONFIG_FILE;
    resetRuntimeConfigForTests();
    satelliteRuntimeConfig();
  });

  function withTopology(topology: "SHARED" | "DEDICATED" | "ONPREM") {
    setRuntimeConfigMemory({ ...getRuntimeConfigMemory(), deploymentTopology: topology });
  }

  it("SHARED topology skips implicit process org", () => {
    setRuntimeOrganizationId(BOUND);
    withTopology("SHARED");
    assert.equal(isSharedDeploymentTopology(), true);
    assert.equal(isSingleOrganizationDeployment(), false);
    assert.equal(enterSingleOrganizationTenantIfNeeded(), undefined);
  });

  it("DEDICATED enters process bind when ALS empty", () => {
    setRuntimeOrganizationId(BOUND);
    withTopology("DEDICATED");
    const id = enterSingleOrganizationTenantIfNeeded();
    assert.equal(id, BOUND);
    assert.equal(resolveSatelliteTenantOrgId(), BOUND);
  });

  it("DEDICATED respects existing ALS over process bind", () => {
    setRuntimeOrganizationId(BOUND);
    withTopology("DEDICATED");
    const id = runWithSatelliteTenant({ organizationId: ALS_ORG }, () =>
      enterSingleOrganizationTenantIfNeeded(),
    );
    assert.equal(id, ALS_ORG);
    assert.equal(getSatelliteTenantContext()?.organizationId, ALS_ORG);
  });

  it("runInSingleOrganizationTenant wraps background work", async () => {
    setRuntimeOrganizationId(BOUND);
    withTopology("ONPREM");
    const seen = await runInSingleOrganizationTenant(async () => resolveSatelliteTenantOrgId());
    assert.equal(seen, BOUND);
    assert.equal(resolveSingleOrganizationIdOrThrow(), BOUND);
  });
});