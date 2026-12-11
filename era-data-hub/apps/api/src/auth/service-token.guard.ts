import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { Request } from "express";
import { secretMatches } from "@era/satellite-kit/secrets";

@Injectable()
export class ServiceTokenGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request>();
    const header = req.headers.authorization?.trim();
    const bearer = header?.startsWith("Bearer ") ? header.slice(7).trim() : null;
    const token = bearer ?? (req.headers["x-service-token"] as string | undefined)?.trim();
    if (token && secretMatches("DATA_HUB_SERVICE_TOKEN", token, Date.now(), process.env, this.config)) {
      (req as Request & { authKind?: string }).authKind = "service";
      return true;
    }
    return false;
  }
}
