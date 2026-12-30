import { Body, Controller, Post } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { ServiceAuth } from "../../common/auth/service-auth.decorator";
import { WorkforceSeatService } from "./workforce-seat.service";

type SeatCheckBody = {
  organizationId: string;
  globalPersonId?: string;
  cpEmploymentId?: string;
};

@ApiTags("licensing-seats")
@ServiceAuth("licensingSeatCheck")
@Controller("internal/v1/licensing/seats")
export class LicensingSeatsController {
  constructor(private readonly seats: WorkforceSeatService) {}

  @Post("check")
  @ApiOperation({ summary: "Canonical workforce seat check (one person one seat)" })
  async check(@Body() body: SeatCheckBody) {
    return this.seats.checkSeatPolicy(body.organizationId, {
      globalPersonId: body.globalPersonId,
      cpEmploymentId: body.cpEmploymentId,
    });
  }
}