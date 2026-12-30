import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PassportStrategy } from "@nestjs/passport";
import type { UserRole } from "@erafinance/database";
import type { Request } from "express";
import { ExtractJwt, Strategy } from "passport-jwt";
import { cachedSecret } from "@era/satellite-kit/secrets";
import { AuthService } from "../auth.service";
import { FINANCE_STAFF_ACCESS_COOKIE } from "../auth-staff-cookies";
import {
  financeStaffAccessTokenFromRequest,
  financeStaffBearerFromRequest,
} from "../finance-staff-request-tokens";
import { staffSessionCookieName } from "@era/contracts";

export type AccessTokenPayload = {
  sub: string;
  email: string;
  organizationId: string | null;
  role: UserRole | null;
  permissions?: string[];
  isOwner?: boolean;
  sessionVersion?: number;
  sid?: string;
  jti?: string;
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
      jwtFromRequest: ExtractJwt.fromExtractors([
        (req: Request) => financeStaffBearerFromRequest(req) ?? null,
        (req: Request) => {
          const cookies = req.cookies as Record<string, string | undefined> | undefined;
          const staffCookie =
            process.env.FINANCE_AUTH_COOKIE_NAME?.trim() ||
            staffSessionCookieName("finance_core");
          const fromCookie =
            cookies?.[FINANCE_STAFF_ACCESS_COOKIE]?.trim() ||
            cookies?.[staffCookie]?.trim();
          return fromCookie || null;
        },
      ]),
      ignoreExpiration: false,
      passReqToCallback: true,
      secretOrKeyProvider: (_request, _rawJwtToken, done) => {
        try {
          done(null, cachedSecret("ERA_JWT_SECRET", process.env, config));
        } catch (err) {
          done(err as Error, undefined);
        }
      },
    });
  }

  validate(req: Request, payload: AccessTokenPayload) {
    const token = financeStaffAccessTokenFromRequest(req);
    return this.auth.validateUserForJwtPayload(payload, token ?? undefined);
  }
}