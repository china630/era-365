/**
 * Isolated Postgres: orchestrator billing writes on quota assert paths (single writer).
 */
import { randomUUID } from "crypto";
import {
  BillingStatus,
  PrismaClient,
  TariffTier,
} from "@era365/database";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { BillingMeterService } from "../billing/billing-meter.service";
import { SystemConfigService } from "../system-config/system-config.service";
import { ControlPlanePrismaService } from "../prisma/control-plane-prisma.service";
import { QuotaService } from "./quota.service";
import { CreditExceededException } from "../billing/credit-exceeded.exception";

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

describeDb("QuotaService billing integration", () => {
  const activeOrgId = randomUUID();
  const hardBlockOrgId = randomUUID();

  let quota: QuotaService;

  beforeAll(async () => {
    const cp = prisma as unknown as ControlPlanePrismaService;
    const systemConfig = {
      getMeterUnitPricing: jest.fn().mockResolvedValue({
        pricePerInvoiceAzn: 0,
        pricePerGbMonthAzn: 1,
        pricePerUserMonthAzn: 0,
        pricePerWhatsappAlertAzn: 0,
        pricePerOcrPageAzn: 0,
      }),
      getJson: jest.fn().mockResolvedValue(10_000),
      setJson: jest.fn(),
    } as unknown as SystemConfigService;
    const billingMeter = new BillingMeterService(prisma as never, cp, systemConfig);
    quota = new QuotaService(prisma as never, systemConfig, billingMeter);

    await prisma.organization.createMany({
      data: [
        {
          id: activeOrgId,
          name: "Quota active",
          publicOrgNumber: Math.floor(100_000 + Math.random() * 700_000),
          billingStatus: BillingStatus.ACTIVE,
        },
        {
          id: hardBlockOrgId,
          name: "Quota hard block",
          publicOrgNumber: Math.floor(800_000 + Math.random() * 100_000),
          billingStatus: BillingStatus.HARD_BLOCK,
        },
      ],
    });
    await prisma.organizationSubscription.createMany({
      data: [
        {
          organizationId: activeOrgId,
          currentTier: TariffTier.TIER_0,
          isTrial: false,
        },
        {
          organizationId: hardBlockOrgId,
          currentTier: TariffTier.TIER_0,
          isTrial: false,
        },
      ],
    });
  });

  afterAll(async () => {
    await prisma.usageMeterEvent.deleteMany({
      where: { organizationId: { in: [activeOrgId, hardBlockOrgId] } },
    });
    await prisma.organizationSubscription.deleteMany({
      where: { organizationId: { in: [activeOrgId, hardBlockOrgId] } },
    });
    await prisma.organization.deleteMany({
      where: { id: { in: [activeOrgId, hardBlockOrgId] } },
    });
    await prisma.$disconnect();
    await pool.end();
  });

  it("allows employee quota assert for active org", async () => {
    await expect(quota.assertEmployeeQuota(activeOrgId)).resolves.toBeUndefined();
  });

  it("rejects hard-blocked org on employee assert", async () => {
    await expect(quota.assertEmployeeQuota(hardBlockOrgId)).rejects.toBeInstanceOf(
      CreditExceededException,
    );
  });

  it("writes exactly one usage row per storage assert on active org", async () => {
    await prisma.organization.update({
      where: { id: activeOrgId },
      data: { accumulatedBalance: 0, billingPeriodKey: null },
    });
    await prisma.usageMeterEvent.deleteMany({
      where: { organizationId: activeOrgId, actionType: "ORG_WORKSPACE_MONTHLY" },
    });
    const bytes = Math.ceil(0.01 * 1024 ** 3);
    const before = await prisma.usageMeterEvent.count({
      where: { organizationId: activeOrgId, actionType: "ORG_WORKSPACE_MONTHLY" },
    });
    await quota.assertStorageQuota(activeOrgId, bytes);
    const after = await prisma.usageMeterEvent.count({
      where: { organizationId: activeOrgId, actionType: "ORG_WORKSPACE_MONTHLY" },
    });
    expect(after - before).toBe(1);
  });
});