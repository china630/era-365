import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { acceptedSecretValues, secretMatches } from "@era/satellite-kit/secrets";
import { ensureManagedSecretsFresh } from "@era/satellite-kit/secrets/store";

@Injectable()
export class InternalServiceTokenGuard implements CanActivate {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    await ensureManagedSecretsFresh();
    const configured = acceptedSecretValues("FINANCE_INTERNAL_SERVICE_TOKEN");
    if (configured.length === 0) {
      if (process.env.NODE_ENV === "production") {
        throw new UnauthorizedException("Internal service token not configured");
      }
      return true;
    }
    const req = context.switchToHttp().getRequest<{ headers: { authorization?: string } }>();
    const header = req.headers.authorization;
    const token = header?.startsWith("Bearer ")
      ? header.slice(7).trim()
      : header?.trim();
    if (!token || !secretMatches("FINANCE_INTERNAL_SERVICE_TOKEN", token)) {
      throw new UnauthorizedException("Invalid internal service token");
    }
    return true;
  }
}
