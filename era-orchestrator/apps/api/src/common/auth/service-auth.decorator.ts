import { SetMetadata } from "@nestjs/common";
import {
  SERVICE_AUTH_EXCEPTION_KEY,
  SERVICE_AUTH_KEY,
} from "./service-auth.constants";
import type { ServiceAuthPolicy } from "./service-auth-policy";

/** Declares a service-only route; skips user JWT and enforces token policy in ServiceAuthGuard. */
export const ServiceAuth = (policy: ServiceAuthPolicy) =>
  SetMetadata(SERVICE_AUTH_KEY, policy);

/**
 * Mixed or custom in-handler auth (buyer invite, device tokens, forward-auth cookies).
 * Discovery tests treat these as intentional exceptions when a reason is set.
 */
export const ServiceAuthException = (reason: string) =>
  SetMetadata(SERVICE_AUTH_EXCEPTION_KEY, reason);