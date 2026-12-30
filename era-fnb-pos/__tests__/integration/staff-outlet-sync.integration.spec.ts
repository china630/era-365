/**
 * Revocation + F&B-only preservation on real Postgres (review-258-r2 §3).
 */
import { randomUUID } from "crypto";
import { runWithSatelliteTenant } from "@era/satellite-kit/tenancy/satellite-tenant-context";
import { prisma } from "@/lib/prisma";
import { applyStaffOutletAccessSync } from "@/lib/staff-outlet-access.service";

const ORG = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

describe("staff-outlet sync integration", () => {
  beforeAll(async () => {
    await runWithSatelliteTenant({ organizationId: ORG }, async () => {
    await prisma.staffOutletAccess.deleteMany({ where: { organizationId: ORG } });
    await prisma.staffRoster.deleteMany({ where: { organizationId: ORG } });
    await prisma.outlet.deleteMany({ where: { organizationId: ORG } });
    });
  });

  afterAll(async () => {
    await runWithSatelliteTenant({ organizationId: ORG }, async () => {
    await prisma.staffOutletAccess.deleteMany({ where: { organizationId: ORG } });
    await prisma.staffRoster.deleteMany({ where: { organizationId: ORG } });
    await prisma.outlet.deleteMany({ where: { organizationId: ORG } });
    });
  });

  it("revokes linked outlet from desired set but keeps F&B-only NAFTANI", async () => {
    await runWithSatelliteTenant({ organizationId: ORG }, async () => {
    const emp = randomUUID();
    const staff = await prisma.staffRoster.create({
      data: {
        organizationId: ORG,
        staffCode: "W-A",
        fullName: "Waiter A",
        pinHash: "x",
        pinRole: "WAITER",
        cpEmploymentId: emp,
        outletId: null,
        active: true,
      },
    });
    const oTa = await prisma.outlet.create({
      data: {
        organizationId: ORG,
        code: "TA",
        name: "Till A",
        active: true,
        commercialRegistryCode: "FNB-TA",
      },
    });
    const oTa2 = await prisma.outlet.create({
      data: {
        organizationId: ORG,
        code: "TA2",
        name: "Till A2",
        active: true,
        commercialRegistryCode: "FNB-TA2",
      },
    });
    const oNaftani = await prisma.outlet.create({
      data: {
        organizationId: ORG,
        code: "NAFTANI",
        name: "Naftani",
        active: true,
        commercialRegistryCode: null,
      },
    });
    for (const [outletId, isPrimary] of [
      [oTa.id, true],
      [oTa2.id, false],
      [oNaftani.id, false],
    ] as const) {
      await prisma.staffOutletAccess.create({
        data: {
          organizationId: ORG,
          staffId: staff.id,
          outletId,
          isPrimary,
          cpRevision: 4,
        },
      });
    }

    await applyStaffOutletAccessSync({
      organizationId: ORG,
      revision: 5,
      registryOpsCodes: ["TA", "TA2"],
      assignments: [{ cpEmploymentId: emp, outletCode: "FNB-TA2", isPrimary: true }],
    });

    const after = await prisma.staffOutletAccess.findMany({
      where: { organizationId: ORG, staffId: staff.id },
      orderBy: { outletId: "asc" },
    });
    const byOutlet = new Map(after.map((r) => [r.outletId, r]));
    expect(byOutlet.has(oTa.id)).toBe(false);
    expect(byOutlet.get(oTa2.id)?.isPrimary).toBe(true);
    expect(byOutlet.get(oNaftani.id)?.isPrimary).toBe(false);
    const primaryCount = after.filter((r) => r.isPrimary).length;
    expect(primaryCount).toBe(1);
    });
  });
});