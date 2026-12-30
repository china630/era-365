/**
 * Boot / timer stay reconcile runs outside any HTTP request.
 * On SHARED the process organization bind is cleared at boot, so a tenant-scoped
 * Prisma read with no ALS tenant throws SatelliteOrganizationUnboundError.
 */
const tenantAls: { organizationId?: string } = {};

class FakeUnboundError extends Error {
  constructor() {
    super("Satellite organizationId is not bound");
    this.name = "SatelliteOrganizationUnboundError";
  }
}

function requireTenant(): string {
  if (!tenantAls.organizationId) throw new FakeUnboundError();
  return tenantAls.organizationId;
}

jest.mock("@era/satellite-kit", () => ({
  runWithSatelliteTenant: async <T>(ctx: { organizationId?: string }, fn: () => T | Promise<T>): Promise<T> => {
    const prev = tenantAls.organizationId;
    tenantAls.organizationId = ctx.organizationId?.trim() || undefined;
    try {
      return await fn();
    } finally {
      tenantAls.organizationId = prev;
    }
  },
}));

jest.mock("@/lib/cron-organization-ids", () => ({
  fetchClinicPoolOrganizationIds: jest.fn(async () => ["clinic-org-1", "clinic-org-2"]),
}));

const cutoverReads: Array<{ org: string; tenant: string }> = [];

jest.mock("@/lib/prisma", () => ({
  prisma: {
    clinicCutoverPolicy: {
      findUnique: jest.fn(async ({ where }: { where: { organizationId: string } }) => {
        const tenant = requireTenant();
        cutoverReads.push({ org: where.organizationId, tenant });
        return { organizationId: where.organizationId, elektrawebDualRun: false, hotelOrganizationId: null };
      }),
    },
    clinicalEpisode: { findMany: jest.fn(async () => []) },
  },
}));

jest.mock("@/lib/request-organization", () => ({
  enterRequestTenant: (organizationId: string) => {
    tenantAls.organizationId = organizationId;
  },
}));

jest.mock("@/lib/lifecycle-consumer", () => ({ closeEpisodes: jest.fn(async () => ({ closed: 0 })) }));
jest.mock("@/lib/services/sanatorium.service", () => ({ openEpisodeFromStay: jest.fn() }));
jest.mock("@era/satellite-kit/secrets", () => ({ getSecret: () => "" }));

import { reconcileClinicStays } from "@/lib/stay-reconcile";

describe("clinic stay reconcile boot tick without a request tenant", () => {
  beforeEach(() => {
    tenantAls.organizationId = undefined;
    cutoverReads.length = 0;
  });

  it("runs every pool org inside its own tenant instead of throwing SatelliteOrganizationUnboundError", async () => {
    const result = await reconcileClinicStays();
    expect(result.byOrganization).toEqual([
      { organizationId: "clinic-org-1", skipped: "hotel-not-linked" },
      { organizationId: "clinic-org-2", skipped: "hotel-not-linked" },
    ]);
    expect(cutoverReads).toEqual([
      { org: "clinic-org-1", tenant: "clinic-org-1" },
      { org: "clinic-org-2", tenant: "clinic-org-2" },
    ]);
  });

  it("does not leak a tenant after the pass", async () => {
    await reconcileClinicStays();
    expect(tenantAls.organizationId).toBeUndefined();
  });
});
