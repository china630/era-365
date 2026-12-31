import { Body, Controller, Get, Put, Query } from "@nestjs/common";
import { stockWriteOffPolicyPutSchema } from "@era/contracts";
import { ServiceAuth } from "../common/auth/service-auth.decorator";
import { StockWriteOffPolicyService } from "./stock-write-off-policy.service";

@ServiceAuth("financeControlPlane")
@Controller("internal/v1/stock-write-off")
export class StockWriteOffPolicyController {
  constructor(private readonly policies: StockWriteOffPolicyService) {}

  @Get("policy")
  async getPolicy(
    @Query("organizationId") organizationId: string,
    @Query("satelliteKey") satelliteKey: string,
  ) {
    if (!organizationId?.trim() || !satelliteKey?.trim()) {
      return null;
    }
    return this.policies.getPolicy(organizationId.trim(), satelliteKey.trim());
  }

  @Put("policy")
  async putPolicy(
    @Body()
    body: {
      organizationId: string;
      satelliteKey: string;
      timingMode: string;
      actorUserId?: string;
    },
  ) {
    const parsed = stockWriteOffPolicyPutSchema.parse(body);
    return this.policies.putPolicy({
      organizationId: parsed.organizationId,
      satelliteKey: parsed.satelliteKey,
      timingMode: parsed.timingMode,
      actorUserId: body.actorUserId ?? null,
    });
  }
}