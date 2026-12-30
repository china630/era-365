import { Body, Controller, Post } from "@nestjs/common";
import { IsInt, IsString, Min } from "class-validator";
import { ServiceAuth } from "../common/auth/service-auth.decorator";
import { QuotaService } from "./quota.service";

class ReportPosStationsDto {
  @IsString()
  organizationId!: string;

  @IsString()
  satelliteKey!: string;

  @IsInt()
  @Min(0)
  billableStationCount!: number;
}

class ReportClinicCapacityDto {
  @IsString()
  organizationId!: string;

  @IsInt()
  @Min(0)
  roomCount!: number;

  @IsInt()
  @Min(0)
  bedCount!: number;
}

/**
 * Satellites report ERA till/register count (not KKM devices).
 * Authorization: Bearer SATELLITE_EVENT_SERVICE_TOKEN.
 */
@ServiceAuth("satelliteEventOnly")
@Controller("v1/internal/capacity")
export class CapacityInternalController {
  constructor(private readonly quota: QuotaService) {}

  @Post("pos-stations")
  async reportPosStations(@Body() body: ReportPosStationsDto) {
    return this.quota.assertPosStationOverage(
      body.organizationId,
      body.satelliteKey,
      body.billableStationCount,
    );
  }

  @Post("clinic")
  async reportClinicCapacity(@Body() body: ReportClinicCapacityDto) {
    return this.quota.assertClinicCapacityOverage(
      body.organizationId,
      body.roomCount,
      body.bedCount,
    );
  }
}