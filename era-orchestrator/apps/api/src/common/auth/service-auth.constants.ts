export const SERVICE_AUTH_KEY = "era:serviceAuth";
/** Handler-only: exempt from class-level @ServiceAuth (e.g. MDM health). */
export const SERVICE_AUTH_EXEMPT_KEY = "era:serviceAuthExempt";
/**
 * Mixed or custom in-handler auth (buyer invite, device tokens, forward-auth cookies).
 * Discovery tests treat these as intentional exceptions when a reason is set.
 */
export const SERVICE_AUTH_EXCEPTION_KEY = "era:serviceAuthException";