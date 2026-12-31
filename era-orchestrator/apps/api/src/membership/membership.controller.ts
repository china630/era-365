import {
  Controller,
  Get,
  Headers,
  Post,
  Body,
  UnauthorizedException,
} from "@nestjs/common";
import { AuthService } from "../auth/auth.service";
import type { EraJwtPayload } from "../auth/jwt-payload.type";

@Controller()
export class MembershipController {
  constructor(private readonly auth: AuthService) {}

  private async bearerPayloadFromHeader(
    authHeader: string | undefined,
  ): Promise<EraJwtPayload> {
    if (!authHeader?.startsWith("Bearer ")) {
      throw new UnauthorizedException("Bearer token required");
    }
    const token = authHeader.slice(7);
    return this.auth.verifyAccessToken(token);
  }

  @Get("memberships")
  async list(@Headers("authorization") authorization: string | undefined) {
    const payload = await this.bearerPayloadFromHeader(authorization);
    return this.auth.listMemberships(payload.sub);
  }

  @Post("auth/switch-organization")
  async switchOrg(
    @Headers("authorization") authorization: string | undefined,
    @Body() body: { organizationId: string },
  ) {
    const payload = await this.bearerPayloadFromHeader(authorization);
    return this.auth.switchOrganization(
      payload.sub,
      body.organizationId,
      payload.sid,
    );
  }

  @Post("auth/home-organization")
  async setHome(
    @Headers("authorization") authorization: string | undefined,
    @Body() body: { organizationId: string },
  ) {
    const payload = await this.bearerPayloadFromHeader(authorization);
    return this.auth.setHomeOrganization(payload.sub, body.organizationId);
  }
}
