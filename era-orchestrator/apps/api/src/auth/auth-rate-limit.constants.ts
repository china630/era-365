/** Failed-attempt windows for public auth endpoints (WP6). */
export const AUTH_RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
export const AUTH_RATE_LIMIT_WINDOW_SEC = 15 * 60;

export const AUTH_RATE_LIMIT = {
  login: {
    emailIp: 8,
    email: 20,
    ip: 60,
  },
  setPassword: {
    ip: 10,
    tokenOrEmail: 5,
  },
} as const;

export type AuthRateLimitKind = "login" | "refresh" | "set-password";

export const AUTH_RATE_LIMIT_KIND_KEY = "authRateLimitKind";
