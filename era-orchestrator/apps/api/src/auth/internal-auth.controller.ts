import {
  Body,
  Controller,
  Headers,
  NotFoundException,
  Post,
  UnauthorizedException,
} from "@nestjs/common";
import { AuthRateLimited } from "./decorators/auth-rate-limited.decorator";
import { Public } from "./decorators/public.decorator";
import { AuthService } from "./auth.service";
import { VerifyCredentialsDto } from "./dto/verify-credentials.dto";
import { SyncStaffCredentialDto } from "./dto/sync-staff-credential.dto";
import {
  SetStaffPlainPasswordDto,
  UpsertSatelliteStaffDto,
} from "./dto/upsert-satellite-staff.dto";
import { assertMatchingServiceToken } from "../common/utils/internal-service-token.util";

@Public()
@Controller("internal/v1/auth")
export class InternalAuthController {
  constructor(private readonly auth: AuthService) {}

  @AuthRateLimited("login")
  @Post("verify-credentials")
  verifyCredentials(
    @Body() body: VerifyCredentialsDto,
    @Headers("authorization") authorization?: string,
    @Headers("x-service-token") xServiceToken?: string,
  ) {
    assertMatchingServiceToken(authorization, xServiceToken);
    return this.auth.verifyCredentialsForService(body);
  }

  @Post("resolve-staff-email")
  resolveStaffEmail(
    @Body() body: { email?: string },
    @Headers("authorization") authorization?: string,
    @Headers("x-service-token") xServiceToken?: string,
  ) {
    assertMatchingServiceToken(authorization, xServiceToken);
    const email = body.email?.trim().toLowerCase() ?? "";
    if (!email) {
      throw new NotFoundException("Staff user not found");
    }
    return this.auth.resolveStaffUserByEmail(email);
  }

  @Post("upsert-satellite-staff")
  upsertSatelliteStaff(
    @Body() body: UpsertSatelliteStaffDto,
    @Headers("authorization") authorization?: string,
    @Headers("x-service-token") xServiceToken?: string,
  ) {
    assertMatchingServiceToken(authorization, xServiceToken);
    return this.auth.upsertSatelliteStaffAccount(body);
  }

  @Post("set-staff-password")
  setStaffPassword(
    @Body() body: SetStaffPlainPasswordDto,
    @Headers("authorization") authorization?: string,
    @Headers("x-service-token") xServiceToken?: string,
  ) {
    assertMatchingServiceToken(authorization, xServiceToken);
    return this.auth.setStaffPlainPassword(body);
  }

  @Post("rollback-satellite-staff")
  rollbackSatelliteStaff(
    @Body() body: { userId?: string },
    @Headers("authorization") authorization?: string,
    @Headers("x-service-token") xServiceToken?: string,
  ) {
    assertMatchingServiceToken(authorization, xServiceToken);
    const userId = body.userId?.trim() ?? "";
    return this.auth.rollbackSatelliteStaffAccount(userId);
  }

  @Post("sync-staff-credential")
  syncStaffCredential(
    @Body() body: SyncStaffCredentialDto,
    @Headers("authorization") authorization?: string,
    @Headers("x-service-token") xServiceToken?: string,
  ) {
    assertMatchingServiceToken(authorization, xServiceToken);
    return this.auth.syncStaffCredentialFromSatellite(body);
  }

  @Post("mint-staff-cp-session")
  mintStaffCpSession(
    @Body() body: { userId?: string; organizationId?: string },
    @Headers("authorization") authorization?: string,
    @Headers("x-service-token") xServiceToken?: string,
  ) {
    assertMatchingServiceToken(authorization, xServiceToken);
    const userId = body.userId?.trim() ?? "";
    const organizationId = body.organizationId?.trim() ?? "";
    if (!userId || !organizationId) {
      throw new UnauthorizedException("userId and organizationId required");
    }
    return this.auth.mintStaffCpSessionTokens({ userId, organizationId });
  }
}