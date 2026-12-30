import { Controller, Delete, HttpCode, HttpException, Patch, Req } from "@nestjs/common";
import type { Request } from "express";
import { withHotelPublicHttp } from "../../bridge";

const RETIRED = {
  error: "Contract pricing API retired",
  hint: "use SalesContract",
};

@Controller()
export class AdminContractPricingIdController {
  @Patch("api/admin/contract-pricing/:id")
  @HttpCode(410)
  patch_0(@Req() httpReq: Request) {
    return withHotelPublicHttp(httpReq, async () => {
      throw new HttpException(RETIRED, 410);
    });
  }

  @Delete("api/admin/contract-pricing/:id")
  @HttpCode(410)
  delete_1(@Req() httpReq: Request) {
    return withHotelPublicHttp(httpReq, async () => {
      throw new HttpException(RETIRED, 410);
    });
  }
}
