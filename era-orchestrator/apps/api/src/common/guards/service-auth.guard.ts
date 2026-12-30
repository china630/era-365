import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Reflector } from "@nestjs/core";
import { AuthService } from "../../auth/auth.service";
import {
  SERVICE_AUTH_EXCEPTION_KEY,
  SERVICE_AUTH_EXEMPT_KEY,
  SERVICE_AUTH_KEY,
} from "../auth/service-auth.constants";
import type { ServiceAuthPolicy } from "../auth/service-auth-policy";
import { validateServiceAuthPolicy } from "../auth/service-auth-validate";
import { extractServiceToken } from "../utils/internal-service-token.util";

@Injectable()
export class ServiceAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly auth: AuthService,
    private readonly config: ConfigService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const handler = context.getHandler();
    const metatype = context.getClass();

    if (this.reflector.getAllAndOverride<boolean>(SERVICE_AUTH_EXEMPT_KEY, [handler])) {
      return true;
    }

    const handlerPolicy = this.reflector.getAllAndOverride<ServiceAuthPolicy | undefined>(
      SERVICE_AUTH_KEY,
      [handler],
    );
    const classPolicy = this.reflector.getAllAndOverride<ServiceAuthPolicy | undefined>(
      SERVICE_AUTH_KEY,
      [metatype],
    );
    const policy = handlerPolicy ?? classPolicy;
    if (!policy) return true;

    const exceptionReason = this.reflector.getAllAndOverride<string | undefined>(
      SERVICE_AUTH_EXCEPTION_KEY,
      [handler, metatype],
    );
    if (exceptionReason) return true;

    const req = context.switchToHttp().getRequest<{
      headers: {
        authorization?: string;
        "x-service-token"?: string;
        "x-control-plane-service-token"?: string;
      };
    }>();

    try {
      await validateServiceAuthPolicy(policy, {
        authorization: req.headers.authorization,
        xServiceToken: req.headers["x-service-token"],
        xControlPlaneServiceToken: req.headers["x-control-plane-service-token"],
        config: this.config,
      });
    } catch (e) {
      if (e instanceof UnauthorizedException) {
        const presented = extractServiceToken(
          req.headers.authorization,
          req.headers["x-service-token"],
        );
        if (req.headers.authorization?.startsWith("Bearer ") && presented) {
          try {
            await this.auth.verifyAccessToken(req.headers.authorization.slice(7).trim());
            throw new ForbiddenException("User access tokens are not accepted on this route");
          } catch (inner) {
            if (inner instanceof ForbiddenException) throw inner;
          }
        }
      }
      throw e;
    }

    const presented = extractServiceToken(
      req.headers.authorization,
      req.headers["x-service-token"],
    );
    if (req.headers.authorization?.startsWith("Bearer ") && presented) {
      try {
        await this.auth.verifyAccessToken(req.headers.authorization.slice(7).trim());
        throw new ForbiddenException("User access tokens are not accepted on this route");
      } catch (e) {
        if (e instanceof ForbiddenException) throw e;
      }
    }

    return true;
  }
}