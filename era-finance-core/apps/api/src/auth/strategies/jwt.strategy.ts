import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PassportStrategy } from "@nestjs/passport";
import type { UserRole } from "@erafinance/database";
import type { Request } from "express";
import { ExtractJwt, Strategy } from "passport-jwt";
import { staffSessionCookieName } from "@era/contracts";
import { cachedSecret } from "@era/satellite-kit/secrets";
import { AuthService } from "../auth.service";
import {
  FINANCE_STAFF_ACCESS_COOKIE,
} from "../auth-staff-cookies";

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

const STAFF_COOKIE =
  process.env.FINANCE_AUTH_COOKIE_NAME?.trim() ||
  staffSessionCookieName("finance_core");

function staffAccessTokenFromRequest(req: Request): string | null {
  const cookies = req.cookies as Record<string, string | undefined> | undefined;
  const raw =
    cookies?.[FINANCE_STAFF_ACCESS_COOKIE] ??
    cookies?.[STAFF_COOKIE] ??
    ExtractJwt.fromAuthHeaderAsBearerToken()(req);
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
        (req: Request) => staffAccessTokenFromRequest(req),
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
    const token = staffAccessTokenFromRequest(req);
    return this.auth.validateUserForJwtPayload(payload, token ?? undefined);
  }
}