import { Body, Controller, Headers, Post } from "@nestjs/common";
import { AuthRateLimited } from "./decorators/auth-rate-limited.decorator";
import { Public } from "./decorators/public.decorator";
import { AuthService } from "./auth.service";
import { VerifyCredentialsDto } from "./dto/verify-credentials.dto";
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
}