import { Controller, Get, HttpCode, HttpException, Post } from "@nestjs/common";

const RETIRED = {
  error: "Contract pricing API retired",
  hint: "use SalesContract",
};

@Controller()
export class AdminContractPricingController {
  @Get("api/admin/contract-pricing")
  @HttpCode(410)
  get_0() {
    throw new HttpException(RETIRED, 410);
  }

  @Post("api/admin/contract-pricing")
  @HttpCode(410)
  post_1() {
    throw new HttpException(RETIRED, 410);
  }
}
