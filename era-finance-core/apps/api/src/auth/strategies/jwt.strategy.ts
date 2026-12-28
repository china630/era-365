import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PassportStrategy } from "@nestjs/passport";
import type { UserRole } from "@erafinance/database";
import type { Request } from "express";
import { ExtractJwt, Strategy } from "passport-jwt";
import { staffSessionCookieName } from "@era/contracts";
import { cachedSecret } from "@era/satellite-kit/secrets";
import { AuthService } from "../auth.service";
import { FINANCE_STAFF_ACCESS_COOKIE } from "../auth-staff-cookies";

export type AccessTokenPayload = {
  sub: string;
  email: string;
  organizationId: string | null;
  role: UserRole | null;
  permissions?: string[];
  isOwner?: boolean;
  sessionVersion?: number;
  /** Browser extension access tokens (POST /auth/extension/refresh). */
  aud?: string;
};

const STAFF_COOKIE =
  process.env.FINANCE_AUTH_COOKIE_NAME?.trim() ||
  staffSessionCookieName("finance_core");

function staffSessionFromCookie(req: Request): string | null {
  const cookies = req.cookies as Record<string, string | undefined> | undefined;
  const raw = cookies?.[FINANCE_STAFF_ACCESS_COOKIE] ?? cookies?.[STAFF_COOKIE];
  return raw?.trim() || null;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, "jwt") {
  constructor(
    config: ConfigService,
    private readonly auth: AuthService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        ExtractJwt.fromAuthHeaderAsBearerToken(),
        (req: Request) => staffSessionFromCookie(req),
      ]),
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
