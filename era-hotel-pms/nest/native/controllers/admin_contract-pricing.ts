import { Controller, Get, HttpCode, HttpException, Post, Req } from "@nestjs/common";
import type { Request } from "express";
import { withHotelPublicHttp } from "../../bridge";

const RETIRED = {
  error: "Contract pricing API retired",
  hint: "use SalesContract",
};

@Controller()
export class AdminContractPricingController {
  @Get("api/admin/contract-pricing")
  @HttpCode(410)
  get_0(@Req() httpReq: Request) {
    return withHotelPublicHttp(httpReq, async () => {
      throw new HttpException(RETIRED, 410);
    });
  }

  @Post("api/admin/contract-pricing")
  @HttpCode(410)
  post_1(@Req() httpReq: Request) {
    return withHotelPublicHttp(httpReq, async () => {
      throw new HttpException(RETIRED, 410);
    });
  }
}
