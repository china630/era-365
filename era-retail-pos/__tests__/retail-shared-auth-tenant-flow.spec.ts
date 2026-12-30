/**
 * SHARED org isolation harness (mocked). Real Postgres two-org proof: run retail
 * package integration when added; mirrors fnb-shared-auth-tenant-flow.spec.ts.
 */
const ORG_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ORG_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

jest.mock("@era/satellite-kit", () => {
  const tenancy = jest.requireActual(
    "../../packages/satellite-kit/src/tenancy/satellite-tenant-context",
  ) as typeof import("../../packages/satellite-kit/src/tenancy/satellite-tenant-context");
  const orgBind = jest.requireActual(
    "../../packages/satellite-kit/src/tenancy/organization-bind-runtime",
  ) as typeof import("../../packages/satellite-kit/src/tenancy/organization-bind-runtime");
  return {
    ...tenancy,
    clearProcessOrganizationBind: orgBind.clearProcessOrganizationBind,
  };
});

import { clearProcessOrganizationBind } from "../../packages/satellite-kit/src/tenancy/organization-bind-runtime";
import { runWithSatelliteTenant } from "../../packages/satellite-kit/src/tenancy/satellite-tenant-context";
import {
  enterRequestTenant,
  requestOrganizationId,
} from "@/lib/request-organization";

describe("retail SHARED auth tenant reference flow", () => {
  beforeEach(() => {
    clearProcessOrganizationBind();
  });

  it("enterRequestTenant scopes ops stamps per org A then org B", async () => {
    await runWithSatelliteTenant({ organizationId: ORG_A }, async () => {
      enterRequestTenant(ORG_A);
      expect(requestOrganizationId()).toBe(ORG_A);
    });
    await runWithSatelliteTenant({ organizationId: ORG_B }, async () => {
      enterRequestTenant(ORG_B);
      expect(requestOrganizationId()).toBe(ORG_B);
    });
  });
});