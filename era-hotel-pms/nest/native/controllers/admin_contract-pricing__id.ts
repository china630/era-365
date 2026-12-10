import { Controller, Delete, HttpCode, HttpException, Patch } from "@nestjs/common";

const RETIRED = {
  error: "Contract pricing API retired",
  hint: "use SalesContract",
};

@Controller()
export class AdminContractPricingIdController {
  @Patch("api/admin/contract-pricing/:id")
  @HttpCode(410)
  patch_0() {
    throw new HttpException(RETIRED, 410);
  }

  @Delete("api/admin/contract-pricing/:id")
  @HttpCode(410)
  delete_1() {
    throw new HttpException(RETIRED, 410);
  }
}
