import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PassportStrategy } from "@nestjs/passport";
import type { UserRole } from "@erafinance/database";
import { ExtractJwt, Strategy } from "passport-jwt";
import { cachedSecret } from "@era/satellite-kit/secrets";
import { AuthService } from "../auth.service";

export type AccessTokenPayload = {
  sub: string;
  email: string;
  organizationId: string | null;
  role: UserRole | null;
  permissions?: string[];
  isOwner?: boolean;
  /** Browser extension access tokens (POST /auth/extension/refresh). */
  aud?: string;
};

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, "jwt") {
  constructor(
    config: ConfigService,
    private readonly auth: AuthService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKeyProvider: (_request, _rawJwtToken, done) => {
        try {
          done(null, cachedSecret("ERA_JWT_SECRET", process.env, config));
        } catch (err) {
          done(err as Error, undefined);
        }
      },
    });
  }

  validate(payload: AccessTokenPayload) {
    return this.auth.validateUserForJwtPayload(payload);
  }
}
