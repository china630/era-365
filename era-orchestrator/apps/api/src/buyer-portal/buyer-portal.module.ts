import { Module } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { PrismaModule } from "../prisma/prisma.module";
import { resolveJwtSecret } from "../security/jwt-secret.util";
import { BuyerPortalController } from "./buyer-portal.controller";
import { BuyerPortalService } from "./buyer-portal.service";

@Module({
  imports: [
    PrismaModule,
    ConfigModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: resolveJwtSecret(config, "dev-buyer-jwt-secret-min16"),
        signOptions: { expiresIn: "8h" },
      }),
    }),
  ],
  controllers: [BuyerPortalController],
  providers: [BuyerPortalService],
  exports: [BuyerPortalService],
})
export class BuyerPortalModule {}
