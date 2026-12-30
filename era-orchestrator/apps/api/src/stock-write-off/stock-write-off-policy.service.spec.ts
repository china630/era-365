import { StockWriteOffPolicyService } from "./stock-write-off-policy.service";

function build() {
  let row:
    | {
        organizationId: string;
        satelliteKey: string;
        timingMode: string;
        pendingTimingMode: string | null;
        pendingEffectiveOn: Date | null;
        updatedByUserId: string | null;
      }
    | null = null;
  const prisma = {
    organizationSatelliteStockWriteOffPolicy: {
      findUnique: jest.fn(async () => (row ? { ...row } : null)),
      create: jest.fn(async ({ data }: { data: typeof row }) => {
        row = { ...data, pendingTimingMode: null, pendingEffectiveOn: null, updatedByUserId: null };
        return row;
      }),
      update: jest.fn(async ({ data }: { data: Partial<NonNullable<typeof row>> }) => {
        if (!row) throw new Error("missing");
        row = { ...row, ...data };
        return row;
      }),
    },
  };
  return { service: new StockWriteOffPolicyService(prisma as never), get row() {
    return row;
  }, set row(v) {
    row = v;
  } };
}

describe("StockWriteOffPolicyService", () => {
  const org = "00000000-0000-4000-8000-000000000099";

  it("creates first policy immediately", async () => {
    const { service, row } = build();
    const dto = await service.putPolicy({
      organizationId: org,
      satelliteKey: "industry_fnb_pos",
      timingMode: "LEGACY_PAY",
    });
    expect(dto.timingMode).toBe("LEGACY_PAY");
    expect(row?.pendingTimingMode ?? null).toBeNull();
  });

  it("schedules mode change for next Baku day (28.3.6)", async () => {
    const { service } = build();
    await service.putPolicy({
      organizationId: org,
      satelliteKey: "industry_fnb_pos",
      timingMode: "LEGACY_PAY",
    });
    const dto = await service.putPolicy({
      organizationId: org,
      satelliteKey: "industry_fnb_pos",
      timingMode: "NIGHT_AUDIT",
    });
    expect(dto.timingMode).toBe("LEGACY_PAY");
    expect(dto.pendingTimingMode).toBe("NIGHT_AUDIT");
    expect(dto.pendingEffectiveOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});