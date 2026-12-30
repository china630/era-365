import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import {
  clearProcessOrganizationBind,
  resetOrganizationBindForTests,
  setRuntimeOrganizationId,
} from "../tenancy/organization-bind-core";
import { SatelliteOrganizationUnboundError } from "../tenancy/organization-bind-runtime";
import { runWithSatelliteTenant } from "../tenancy/satellite-tenant-context";
import {
  requireIntegrationClientOrganizationId,
  resolveIntegrationClientOrganizationId,
} from "./integration-client-organization";

const ORG_REQUEST = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ORG_BIND = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

describe("integration client organization resolution", () => {
  beforeEach(() => {
    resetOrganizationBindForTests();
    clearProcessOrganizationBind();
  });

  afterEach(() => {
    resetOrganizationBindForTests();
    clearProcessOrganizationBind();
  });

  it("prefers explicit organizationId", () => {
    assert.equal(
      resolveIntegrationClientOrganizationId({ organizationId: ORG_REQUEST }),
      ORG_REQUEST,
    );
  });

  it("uses request ALS before process bind", () => {
    setRuntimeOrganizationId(ORG_BIND);
    const fromAls = runWithSatelliteTenant(
      { organizationId: ORG_REQUEST },
      () => resolveIntegrationClientOrganizationId(),
    );
    assert.equal(fromAls, ORG_REQUEST);
  });

  it("falls back to process bind when ALS and explicit are missing", () => {
    setRuntimeOrganizationId(ORG_BIND);
    assert.equal(resolveIntegrationClientOrganizationId(), ORG_BIND);
  });

  it("returns undefined when unbound and allowProcessBindFallback is false", () => {
    assert.equal(
      resolveIntegrationClientOrganizationId({ allowProcessBindFallback: false }),
      undefined,
    );
  });

  it("requireIntegrationClientOrganizationId throws when nothing is bound", () => {
    assert.throws(
      () => requireIntegrationClientOrganizationId(),
      (err: unknown) => err instanceof SatelliteOrganizationUnboundError,
    );
  });

  it("requireIntegrationClientOrganizationId uses ALS", () => {
    const id = runWithSatelliteTenant({ organizationId: ORG_REQUEST }, () =>
      requireIntegrationClientOrganizationId(),
    );
    assert.equal(id, ORG_REQUEST);
  });
});