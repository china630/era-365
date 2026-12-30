import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { expressCookieReader, expressHeaderReader } from "@era/satellite-kit";
import { getSatelliteSession } from "@/lib/api-utils";
import { runWithNestHttp } from "@/lib/nest-http-context";
import { CONSTRUCTION_SESSION_KEY, type ConstructionRequest } from "../session";

@Injectable()
export class ConstructionStaffGuard implements CanActivate {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<ConstructionRequest>();
    const session = await runWithNestHttp(req, () =>
      getSatelliteSession({
        cookies: expressCookieReader(req),
        headers: expressHeaderReader(req),
      }),
    );
    if (!session?.organizationId?.trim()) {
      throw new UnauthorizedException({ error: "Unauthorized" });
    }
    req[CONSTRUCTION_SESSION_KEY] = session;
    return true;
  }
}
