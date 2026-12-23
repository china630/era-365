import { Body, Controller, Get, Post, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { CP_PERMISSION } from "@era/contracts";
import { Permissions } from "../common/decorators/permissions.decorator";
import { PermissionsGuard } from "../common/guards/permissions.guard";
import { OrganizationId } from "../common/org-id.decorator";
import { SatelliteSkuMappingService } from "./satellite-sku-mapping.service";

const mapSkuBodySchema = z.object({
  externalSku: z.string().min(1),
  productId: z.string().uuid(),
});

@ApiTags("inventory")
@ApiBearerAuth("bearer")
@Controller("inventory/satellite-sku-mapping")
@UseGuards(PermissionsGuard)
export class SatelliteSkuMappingController {
  constructor(private readonly skuMapping: SatelliteSkuMappingService) {}

  @Get()
  @Permissions(CP_PERMISSION.API_LEDGER_POST)
  @ApiOperation({ summary: "Quantity lines waiting for satellite SKU → Finance product mapping" })
  listPending(@OrganizationId() organizationId: string) {
    return this.skuMapping.listPendingParks(organizationId);
  }

  @Post()
  @Permissions(CP_PERMISSION.API_LEDGER_POST)
  @ApiOperation({ summary: "Link satellite SKU to Finance product and repost parked quantity lines" })
  async mapSku(@OrganizationId() organizationId: string, @Body() body: unknown) {
    const parsed = mapSkuBodySchema.parse(body);
    return this.skuMapping.mapExternalSkuToProduct(
      organizationId,
      parsed.externalSku,
      parsed.productId,
    );
  }
}