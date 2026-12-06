import { SetMetadata, UseGuards, UseInterceptors, applyDecorators } from "@nestjs/common";
import {
  AUTH_RATE_LIMIT_KIND_KEY,
  type AuthRateLimitKind,
} from "../auth-rate-limit.constants";
import { AuthRateLimitGuard } from "../auth-rate-limit.guard";
import { AuthRateLimitInterceptor } from "../auth-rate-limit.interceptor";

/** Apply AuthRateLimitGuard + interceptor for a public auth endpoint. */
export function AuthRateLimited(kind: AuthRateLimitKind) {
  return applyDecorators(
    SetMetadata(AUTH_RATE_LIMIT_KIND_KEY, kind),
    UseGuards(AuthRateLimitGuard),
    UseInterceptors(AuthRateLimitInterceptor),
  );
}
