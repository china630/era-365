import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { AuthService } from "../../auth/auth.service";
import { IS_PUBLIC_KEY } from "../../auth/constants";
import {
  SERVICE_AUTH_EXCEPTION_KEY,
  SERVICE_AUTH_KEY,
} from "../auth/service-auth.constants";
import {
  envKeysForServiceAuthPolicy,
  type ServiceAuthPolicy,
} from "../auth/service-auth-policy";
import {
  extractServiceToken,
  serviceTokenMatchesAnyKey,
  anyServiceTokenKeyConfigured,
} from "../utils/internal-service-token.util";

@Injectable()
export class ServiceAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly auth: AuthService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const policy = this.reflector.getAllAndOverride<ServiceAuthPolicy | undefined>(
      SERVICE_AUTH_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!policy) return true;

  // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- discovery guard
    const exceptionReason = this.reflector.getAllAndOverride<string | undefined>(
      SERVICE_AUTH_EXCEPTION_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (exceptionReason) return true;

    const req = context.switchToHttp().getRequest<{
      headers: { authorization?: string; "x-service-token"?: string };
    }>();
    const authorization = req.headers.authorization;
    const xServiceToken = req.headers["x-service-token"];
    const envKeys = envKeysForServiceAuthPolicy(policy);

    if (!anyServiceTokenKeyConfigured(envKeys)) {
      throw new UnauthorizedException("Internal service token not configured");
    }

    const presented = extractServiceToken(authorization, xServiceToken);
    if (!presented) {
      throw new UnauthorizedException("Internal service token required");
    }

    if (serviceTokenMatchesAnyKey(envKeys, presented)) {
      return true;
    }

    if (authorization?.startsWith("Bearer ")) {
      try {
        await this.auth.verifyAccessToken(authorization.slice(7).trim());
        throw new ForbiddenException("User access tokens are not accepted on this route");
      } catch (e) {
        if (e instanceof ForbiddenException) throw e;
      }
    }

    throw new UnauthorizedException("Invalid internal service token");
  }
}