import {
  BadRequestException,
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from "@nestjs/common";
import {
  enterSatelliteTenant,
  enterSingleOrganizationTenantIfNeeded,
  isSharedDeploymentTopology,
  runWithSatelliteTenant,
} from "@era/satellite-kit";
import { Observable } from "rxjs";
import {
  isBankRequestTenantExempt,
  parseBankRequestOrganizationId,
} from "./parse-bank-request-org";

/**
 * SHARED-capable request tenant: BFF / DBO send X-Organization-Id.
 * DEDICATED / ONPREM without the header: kit opens the bound process org in ALS.
 * SHARED without the header is fail-closed (do not silently use compose env).
 */
@Injectable()
export class BankRequestTenantInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context.switchToHttp().getRequest<{
      headers?: Record<string, string | string[] | undefined>;
      originalUrl?: string;
      url?: string;
    }>();
    const path = req.originalUrl ?? req.url ?? "";
    if (isBankRequestTenantExempt(path)) {
      return next.handle();
    }
    const organizationId = parseBankRequestOrganizationId(req.headers);
    if (isSharedDeploymentTopology() && !organizationId) {
      throw new BadRequestException("organizationId is required");
    }
    if (organizationId) {
      enterSatelliteTenant({ organizationId });
      return runWithSatelliteTenant({ organizationId }, () => next.handle());
    }
    try {
      const bound = enterSingleOrganizationTenantIfNeeded();
      if (!bound) {
        return next.handle();
      }
      return runWithSatelliteTenant({ organizationId: bound }, () => next.handle());
    } catch {
      return next.handle();
    }
  }
}
