import { Controller, Get, Param, Query } from "@nestjs/common";
import { ServiceAuth } from "../common/auth/service-auth.decorator";
import { HoldingsService } from "./holdings.service";

@ServiceAuth("orchestratorInternalOrControlPlane")
@Controller("internal/v1/holdings")
export class InternalHoldingsController {
  constructor(private readonly holdings: HoldingsService) {}

  @Get()
  listForUser(@Query("userId") userId: string) {
    return this.holdings.listHoldingsForReportAccess(userId);
  }

  @Get(":id")
  getForUser(@Param("id") id: string, @Query("userId") userId: string) {
    return this.holdings.getHoldingForUserInternal(userId, id);
  }
}