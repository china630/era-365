import { randomUUID } from "crypto";
import { CommercialOutletStatus, PrismaClient } from "@era365/database";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { SATELLITE_KEY_FNB } from "../satellite-events/satellite-endpoint-registry.service";

const SATELLITE_KEY_RETAIL = "industry_retail";
import { StructureService } from "./structure.service";

function dbUrl(): string | undefined {
  return (
    process.env.ORCHESTRATOR_INTEGRATION_DATABASE_URL?.trim() ||
    process.env.DATABASE_URL?.trim() ||
    undefined
  );
}

const url = dbUrl();
const describeDb = url ? describe : describe.skip;

const pool = new Pool({ connectionString: url });
const prisma = new PrismaClient({ adapter: new PrismaPg(pool as unknown as never) });

describeDb("StructureService.upsertOutletFromSatellite (integration)", () => {
  const organizationId = randomUUID();
  const structure = new StructureService(
    prisma as never,
    {} as never,
    {} as never,
    { fireAndForget: jest.fn() } as never,
  );

  beforeAll(async () => {
    await prisma.organization.create({
      data: {
        id: organizationId,
        name: "Structure upsert test",
        publicOrgNumber: Math.floor(100_000 + Math.random() * 800_000),
      },
    });
  });

  afterAll(async () => {
    await prisma.commercialOutlet.deleteMany({ where: { organizationId } });
    await prisma.organization.delete({ where: { id: organizationId } });
    await prisma.$disconnect();
    await pool.end();
  });

  it("preserves control-plane display name when retail sends code as name", async () => {
    await prisma.commercialOutlet.create({
      data: {
        organizationId,
        satelliteKey: SATELLITE_KEY_RETAIL,
        code: "RETAIL-1",
        name: "Beautiful Name",
        status: CommercialOutletStatus.ACTIVE,
      },
    });
    const row = await structure.upsertOutletFromSatellite({
      organizationId,
      satelliteKey: SATELLITE_KEY_RETAIL,
      code: "RETAIL-1",
      name: "RETAIL-1",
    });
    expect(row.name).toBe("Beautiful Name");
  });

  it("reuses FNB-X row when F&B registers code X", async () => {
    const existing = await prisma.commercialOutlet.create({
      data: {
        organizationId,
        satelliteKey: SATELLITE_KEY_FNB,
        code: "FNB-DISKO",
        name: "Disko",
        status: CommercialOutletStatus.ACTIVE,
      },
    });
    const row = await structure.upsertOutletFromSatellite({
      organizationId,
      satelliteKey: SATELLITE_KEY_FNB,
      code: "DISKO",
      name: "DISKO",
    });
    expect(row.id).toBe(existing.id);
    expect(row.code).toBe("FNB-DISKO");
    expect(row.status).toBe(CommercialOutletStatus.ACTIVE);
    const count = await prisma.commercialOutlet.count({
      where: { organizationId, satelliteKey: SATELLITE_KEY_FNB, code: { in: ["DISKO", "FNB-DISKO"] } },
    });
    expect(count).toBe(1);
  });
});