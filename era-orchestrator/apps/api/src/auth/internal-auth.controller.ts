import { Body, Controller, Headers, Post } from "@nestjs/common";
import { Public } from "./decorators/public.decorator";
import { AuthService } from "./auth.service";
import { assertMatchingServiceToken } from "../common/utils/internal-service-token.util";

type VerifyCredentialsBody = {
  email: string;
  password: string;
  organizationId?: string;
};

@Public()
@Controller("internal/v1/auth")
export class InternalAuthController {
  constructor(private readonly auth: AuthService) {}

  @Post("verify-credentials")
  verifyCredentials(
    @Body() body: VerifyCredentialsBody,
    @Headers("authorization") authorization?: string,
    @Headers("x-service-token") xServiceToken?: string,
  ) {
    assertMatchingServiceToken(authorization, xServiceToken);
    return this.auth.verifyCredentialsForService(body);
  }
}