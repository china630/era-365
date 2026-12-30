import { Injectable } from "@nestjs/common";
import {
  stockWriteOffPolicySchema,
  stockWriteOffTimingModeSchema,
  type StockWriteOffTimingMode,
} from "@era/contracts";
import { bakuDateKey } from "@era/satellite-kit/time";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class StockWriteOffPolicyService {
  constructor(private readonly prisma: PrismaService) {}

  async getPolicy(organizationId: string, satelliteKey: string) {
    const row = await this.prisma.organizationSatelliteStockWriteOffPolicy.findUnique({
      where: {
        organizationId_satelliteKey: { organizationId, satelliteKey },
      },
    });
    if (!row) return null;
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

  async putPolicy(input: {
    organizationId: string;
    satelliteKey: string;
    timingMode: StockWriteOffTimingMode;
    actorUserId?: string | null;
    nextBusinessDate?: Date;
  }) {
    const timingMode = stockWriteOffTimingModeSchema.parse(input.timingMode);
    const effectiveOn = input.nextBusinessDate ?? new Date();
    const row = await this.prisma.organizationSatelliteStockWriteOffPolicy.upsert({
      where: {
        organizationId_satelliteKey: {
          organizationId: input.organizationId,
          satelliteKey: input.satelliteKey,
        },
      },
      create: {
        organizationId: input.organizationId,
        satelliteKey: input.satelliteKey,
        timingMode,
        updatedByUserId: input.actorUserId ?? null,
      },
      update: {
        timingMode,
        pendingTimingMode: null,
        pendingEffectiveOn: null,
        updatedByUserId: input.actorUserId ?? null,
      },
    });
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
}