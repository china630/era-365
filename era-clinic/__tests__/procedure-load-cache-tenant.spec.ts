import { runWithSatelliteTenant } from "@era/satellite-kit";
import {
  getProcedureLoadMatrix,
  invalidateProcedureLoadCache,
} from "@/domain/planning/procedure-load.service";

const ORG_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ORG_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

jest.mock("@/lib/prisma", () => ({
  prisma: {
    procedureOrder: { findMany: jest.fn(async () => []) },
    procedureType: { findMany: jest.fn(async () => []) },
    resource: { findMany: jest.fn(async () => []) },
  },
}));

jest.mock("@/domain/settings/scheduling-settings", () => ({
  getSchedulingSettings: jest.fn(async () => ({
    procedureLoadHorizonDays: 7,
    dayStartHour: 8,
    dayEndHour: 18,
    lunchStartHour: 12,
    lunchEndHour: 13,
  })),
}));

jest.mock("@/domain/planning/clinic-day", () => ({
  listClinicDays: jest.fn(async () => []),
}));

jest.mock("@/domain/catalog/catalog-display-name.service", () => ({
  loadCatalogDisplayNameMap: jest.fn(async () => new Map()),
  resolveOrderDisplayName: jest.fn(
    ({ procedureCode, procedureName }: { procedureCode: string; procedureName?: string }) =>
      procedureName ?? procedureCode,
  ),
}));

describe("procedure-load cache tenant isolation", () => {
  beforeEach(() => {
    invalidateProcedureLoadCache();
  });

  it("does not reuse cached matrix across organizations", async () => {
    const matrixA = await runWithSatelliteTenant({ organizationId: ORG_A }, async () =>
      getProcedureLoadMatrix({ bypassCache: true, locale: "az", topN: 5 }),
    );
    await runWithSatelliteTenant({ organizationId: ORG_A }, async () =>
      getProcedureLoadMatrix({ locale: "az", topN: 5 }),
    );

    const matrixB = await runWithSatelliteTenant({ organizationId: ORG_B }, async () =>
      getProcedureLoadMatrix({ locale: "az", topN: 5 }),
    );

    expect(matrixB.fromYmd).toBe(matrixA.fromYmd);
    expect(matrixB.toYmd).toBe(matrixA.toYmd);
    const cachedA = await runWithSatelliteTenant({ organizationId: ORG_A }, async () =>
      getProcedureLoadMatrix({ locale: "az", topN: 5 }),
    );
    expect(cachedA).toBe(matrixA);
    expect(matrixB).not.toBe(matrixA);
  });
});