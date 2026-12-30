import { Global, Module, forwardRef } from "@nestjs/common";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { JwtModule } from "@nestjs/jwt";
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard";
import { ServiceAuthGuard } from "../common/guards/service-auth.guard";
import { MdmModule } from "../mdm/mdm.module";
import { PrismaModule } from "../prisma/prisma.module";
import { resolveJwtSecret } from "../security/jwt-secret.util";
import { ReferralsModule } from "../referrals/referrals.module";
import { SubscriptionTrialModule } from "../subscription/subscription-trial.module";
import { AuthController } from "./auth.controller";
import { InternalAuthController } from "./internal-auth.controller";
import { AuthRateLimitGuard } from "./auth-rate-limit.guard";
import { AuthRateLimitInterceptor } from "./auth-rate-limit.interceptor";
import { AuthRateLimitService } from "./auth-rate-limit.service";
import { AuthService } from "./auth.service";
import { HandoffTicketStore } from "./handoff-ticket.store";
import { WellKnownController } from "./well-known.controller";

@Global()
@Module({
  imports: [
    PrismaModule,
    forwardRef(() => MdmModule),
    ReferralsModule,
    SubscriptionTrialModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      useFactory: (config: ConfigService) => ({
        secret: resolveJwtSecret(config, "dev-era-jwt-secret-local-only"),
        signOptions: { algorithm: "HS256" },
      }),
      inject: [ConfigService],
    }),
  ],
  controllers: [AuthController, InternalAuthController, WellKnownController],
  providers: [
    AuthService,
    HandoffTicketStore,
    JwtAuthGuard,
    ServiceAuthGuard,
    AuthRateLimitService,
    AuthRateLimitGuard,
    AuthRateLimitInterceptor,
  ],
  exports: [
    AuthService,
    JwtModule,
    JwtAuthGuard,
    ServiceAuthGuard,
    AuthRateLimitService,
    AuthRateLimitGuard,
    AuthRateLimitInterceptor,
  ],
})
export class AuthModule {}
