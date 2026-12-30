import {
  Body,
  Controller,
  Headers,
  Post,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { ServiceAuthException } from "../../common/auth/service-auth.decorator";
import { WorkforceSeatService } from "./workforce-seat.service";
import { acceptedSecretValues, secretMatches } from "@era/satellite-kit/secrets";
import { ensureManagedSecretsFresh } from "@era/satellite-kit/secrets/store";

type SeatCheckBody = {
  organizationId: string;
  globalPersonId?: string;
  cpEmploymentId?: string;
};

@ApiTags("licensing-seats")
@ServiceAuthException("ORCHESTRATOR_INTERNAL with SATELLITE_EVENT fallback and rotation in assertToken")
@Controller("internal/v1/licensing/seats")
export class LicensingSeatsController {
  constructor(
    private readonly seats: WorkforceSeatService,
    private readonly config: ConfigService,
  ) {}

  private async assertToken(auth?: string) {
    await ensureManagedSecretsFresh();
    const token = auth?.startsWith("Bearer ") ? auth.slice(7).trim() : auth?.trim();
    if (
      acceptedSecretValues("ORCHESTRATOR_INTERNAL_SERVICE_TOKEN", Date.now(), process.env, this.config)
        .length > 0
    ) {
      if (
        !token ||
        !secretMatches("ORCHESTRATOR_INTERNAL_SERVICE_TOKEN", token, Date.now(), process.env, this.config)
      ) {
        throw new UnauthorizedException("Invalid service token");
      }
      return;
    }
    const event = this.config.get<string>("SATELLITE_EVENT_SERVICE_TOKEN")?.trim();
    if (!event) {
      throw new UnauthorizedException("Internal service token not configured");
    }
    if (!token || token !== event) {
      throw new UnauthorizedException("Invalid service token");
    }
  }

  @Post("check")
  @ApiOperation({ summary: "Canonical workforce seat check (one person one seat)" })
  async check(
    @Body() body: SeatCheckBody,
    @Headers("authorization") auth?: string,
  ) {
    await this.assertToken(auth);
    return this.seats.checkSeatPolicy(body.organizationId, {
      globalPersonId: body.globalPersonId,
      cpEmploymentId: body.cpEmploymentId,
    });
  }
}
