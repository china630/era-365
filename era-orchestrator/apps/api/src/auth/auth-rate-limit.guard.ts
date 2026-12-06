import {
  CanActivate,
  ExecutionContext,
  Injectable,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import {
  AUTH_RATE_LIMIT_KIND_KEY,
  type AuthRateLimitKind,
} from "./auth-rate-limit.constants";
import { AuthRateLimitService } from "./auth-rate-limit.service";

@Injectable()
export class AuthRateLimitGuard implements CanActivate {
  constructor(
    private readonly rateLimit: AuthRateLimitService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const kind = this.reflector.getAllAndOverride<AuthRateLimitKind>(
      AUTH_RATE_LIMIT_KIND_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!kind) return true;

    const http = context.switchToHttp();
    const req = http.getRequest<{
      ip?: string;
      headers?: Record<string, string | string[] | undefined>;
      socket?: { remoteAddress?: string };
      body?: Record<string, unknown>;
    }>();
    const res = http.getResponse<{
      setHeader?(name: string, value: string | number): void;
    }>();

    const body = req.body ?? {};
    const email = AuthRateLimitService.normalizeEmail(body.email);
    const tokenOrEmail =
      kind === "refresh"
        ? String(body.refreshToken ?? "").trim() || null
        : String(body.token ?? "").trim() || email || null;

    await this.rateLimit.assertAllowedWithHeaders(
      {
        kind,
        email: email || null,
        tokenOrEmail,
        ip: AuthRateLimitService.clientIpFromRequest(req),
      },
      res,
    );
    return true;
  }
}
