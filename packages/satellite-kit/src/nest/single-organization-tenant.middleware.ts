import type { RequestHandler } from "express";
import { SatelliteOrganizationUnboundError } from "../tenancy/organization-bind-runtime";
import {
  enterSingleOrganizationTenantIfNeeded,
  isSharedDeploymentTopology,
} from "../tenancy/single-organization-tenant";

/**
 * Nest / Express entry: on DEDICATED / ONPREM (and unconfigured topology) stamp the
 * bound organization into ALS before route handlers. SHARED pool skips — session/S2S
 * must bind explicitly. Unbound process: public routes still run; tenant Prisma throws
 * fail-closed until `ERA_SATELLITE_ORGANIZATION_ID` or bind API is configured.
 */
export function satelliteSingleOrganizationTenantMiddleware(): RequestHandler {
  return (_req, _res, next) => {
    if (isSharedDeploymentTopology()) {
      next();
      return;
    }
    try {
      enterSingleOrganizationTenantIfNeeded();
      next();
    } catch (err) {
      if (err instanceof SatelliteOrganizationUnboundError) {
        next();
        return;
      }
      next(err);
    }
  };
}

export function applySatelliteSingleOrganizationTenantMiddleware(app: {
  use: (handler: RequestHandler) => void;
}): void {
  app.use(satelliteSingleOrganizationTenantMiddleware());
}