import {
  CallHandler,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  NestInterceptor,
  UnauthorizedException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { Observable, catchError, from, switchMap, throwError } from "rxjs";
import {
  AUTH_RATE_LIMIT_KIND_KEY,
  type AuthRateLimitKind,
} from "./auth-rate-limit.constants";
import { AuthRateLimitService } from "./auth-rate-limit.service";

@Injectable()
export class AuthRateLimitInterceptor implements NestInterceptor {
  constructor(
    private readonly rateLimit: AuthRateLimitService,
    private readonly reflector: Reflector,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const kind = this.reflector.getAllAndOverride<AuthRateLimitKind>(
      AUTH_RATE_LIMIT_KIND_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!kind) return next.handle();

    const req = context.switchToHttp().getRequest<{
      ip?: string;
      headers?: Record<string, string | string[] | undefined>;
      socket?: { remoteAddress?: string };
      body?: Record<string, unknown>;
    }>();
    const body = req.body ?? {};
    const email = AuthRateLimitService.normalizeEmail(body.email);
    const tokenOrEmail =
      kind === "refresh"
        ? String(body.refreshToken ?? "").trim() || null
        : String(body.token ?? "").trim() || email || null;
    const identity = {
      kind,
      email: email || null,
      tokenOrEmail,
      ip: AuthRateLimitService.clientIpFromRequest(req),
    };

    return next.handle().pipe(
      switchMap((value) =>
        from(this.rateLimit.clearPairOnSuccess(identity)).pipe(
          switchMap(() => from([value])),
        ),
      ),
      catchError((err: unknown) => {
        if (this.isCredentialFailure(err)) {
          return from(this.rateLimit.recordFailure(identity)).pipe(
            switchMap(() => throwError(() => err)),
          );
        }
        return throwError(() => err);
      }),
    );
  }

  private isCredentialFailure(err: unknown): boolean {
    if (err instanceof UnauthorizedException) return true;
    if (err instanceof HttpException) {
      return err.getStatus() === HttpStatus.UNAUTHORIZED;
    }
    return false;
  }
}
