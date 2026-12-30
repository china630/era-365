import { SetMetadata } from "@nestjs/common";
import {
  SERVICE_AUTH_EXCEPTION_KEY,
  SERVICE_AUTH_EXEMPT_KEY,
  SERVICE_AUTH_KEY,
} from "./service-auth.constants";
import type { ServiceAuthPolicy } from "./service-auth-policy";

/** Declares a service-only route; skips user JWT and enforces token policy in ServiceAuthGuard. */
export const ServiceAuth = (policy: ServiceAuthPolicy) =>
  SetMetadata(SERVICE_AUTH_KEY, policy);

/** Opt out of class-level @ServiceAuth on this handler only (must pair with @Public() for anonymous health). */
export const ServiceAuthExempt = () => SetMetadata(SERVICE_AUTH_EXEMPT_KEY, true);

/**
 * Mixed or custom in-handler auth. ServiceAuthGuard does not enforce; document the reason in ADR.
 */
export const ServiceAuthException = (reason: string) =>
  SetMetadata(SERVICE_AUTH_EXCEPTION_KEY, reason);