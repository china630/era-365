import { Injectable } from "@nestjs/common";
import {
  stockWriteOffPolicySchema,
  stockWriteOffTimingModeSchema,
  type StockWriteOffTimingMode,
} from "@era/contracts";
import { addBakuDays, bakuDateKey } from "@era/satellite-kit/time";

function resolveActivePolicyTimingMode(
  policy: {
    timingMode: StockWriteOffTimingMode;
    pendingTimingMode?: StockWriteOffTimingMode | null;
    pendingEffectiveOn?: string | null;
  },
  todayBakuYmd: string,
): StockWriteOffTimingMode {
  if (
    policy.pendingTimingMode &&
    policy.pendingEffectiveOn &&
    todayBakuYmd >= policy.pendingEffectiveOn
  ) {
    return policy.pendingTimingMode;
  }
  return policy.timingMode;
}
import { PrismaService } from "../prisma/prisma.service";

type StockWriteOffPolicyRow = {
  organizationId: string;
  satelliteKey: string;
  timingMode: string;
  pendingTimingMode: string | null;
  pendingEffectiveOn: Date | null;
  updatedByUserId: string | null;
  createdAt: Date;
  updatedAt: Date;
};

@Injectable()
export class StockWriteOffPolicyService {
  constructor(private readonly prisma: PrismaService) {}

  private toDto(row: {
    organizationId: string;
    satelliteKey: string;
    timingMode: string;
    pendingTimingMode: string | null;
    pendingEffectiveOn: Date | null;
  }) {
    return stockWriteOffPolicySchema.parse({
      organizationId: row.organizationId,
      satelliteKey: row.satelliteKey,
      timingMode: stockWriteOffTimingModeSchema.parse(row.timingMode),
      pendingTimingMode: row.pendingTimingMode
        ? stockWriteOffTimingModeSchema.parse(row.pendingTimingMode)
        : null,
      pendingEffectiveOn: row.pendingEffectiveOn
        ? bakuDateKey(row.pendingEffectiveOn)
        : null,
    });
  }

  private async promotePendingIfDue(
    row: StockWriteOffPolicyRow,
  ): Promise<StockWriteOffPolicyRow> {
    const today = bakuDateKey(new Date());
    if (
      !row.pendingTimingMode ||
      !row.pendingEffectiveOn ||
      today < bakuDateKey(row.pendingEffectiveOn)
    ) {
      return row;
    }
    return this.prisma.organizationSatelliteStockWriteOffPolicy.update({
      where: {
        organizationId_satelliteKey: {
          organizationId: row.organizationId,
          satelliteKey: row.satelliteKey,
        },
      },
      data: {
        timingMode: row.pendingTimingMode,
        pendingTimingMode: null,
        pendingEffectiveOn: null,
      },
    });
  }

  async getPolicy(organizationId: string, satelliteKey: string) {
    let row = await this.prisma.organizationSatelliteStockWriteOffPolicy.findUnique({
      where: {
        organizationId_satelliteKey: { organizationId, satelliteKey },
      },
    });
    if (!row) return null;
    row = await this.promotePendingIfDue(row);
    return this.toDto(row);
  }

  async putPolicy(input: {
    organizationId: string;
    satelliteKey: string;
    timingMode: StockWriteOffTimingMode;
    actorUserId?: string | null;
  }) {
    const timingMode = stockWriteOffTimingModeSchema.parse(input.timingMode);
    const existing = await this.prisma.organizationSatelliteStockWriteOffPolicy.findUnique({
      where: {
        organizationId_satelliteKey: {
          organizationId: input.organizationId,
          satelliteKey: input.satelliteKey,
        },
      },
    });
    if (!existing) {
      const row = await this.prisma.organizationSatelliteStockWriteOffPolicy.create({
        data: {
          organizationId: input.organizationId,
          satelliteKey: input.satelliteKey,
          timingMode,
          updatedByUserId: input.actorUserId ?? null,
        },
      });
      return this.toDto(row);
    }
    const promoted = await this.promotePendingIfDue(existing);
    const today = bakuDateKey(new Date());
    const active = resolveActivePolicyTimingMode(
      {
        timingMode: stockWriteOffTimingModeSchema.parse(promoted.timingMode),
        pendingTimingMode: promoted.pendingTimingMode
          ? stockWriteOffTimingModeSchema.parse(promoted.pendingTimingMode)
          : null,
        pendingEffectiveOn: promoted.pendingEffectiveOn
          ? bakuDateKey(promoted.pendingEffectiveOn)
          : null,
      },
      today,
    );
    if (timingMode === active) {
      const row = await this.prisma.organizationSatelliteStockWriteOffPolicy.update({
        where: {
          organizationId_satelliteKey: {
            organizationId: input.organizationId,
            satelliteKey: input.satelliteKey,
          },
        },
        data: {
          pendingTimingMode: null,
          pendingEffectiveOn: null,
          updatedByUserId: input.actorUserId ?? null,
        },
      });
      return this.toDto(row);
    }
    const nextYmd = addBakuDays(today, 1);
    const row = await this.prisma.organizationSatelliteStockWriteOffPolicy.update({
      where: {
        organizationId_satelliteKey: {
          organizationId: input.organizationId,
          satelliteKey: input.satelliteKey,
        },
      },
      data: {
        pendingTimingMode: timingMode,
        pendingEffectiveOn: new Date(`${nextYmd}T12:00:00.000Z`),
        updatedByUserId: input.actorUserId ?? null,
      },
    });
    return this.toDto(row);
  }
}