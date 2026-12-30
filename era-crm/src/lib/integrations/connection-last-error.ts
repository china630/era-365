/** Safe operator-facing connection errors (no secret fragments, paths, or raw DB text). */
export const CONNECTION_LAST_ERROR = {
  INVALID_SECRETS: "Invalid connection secrets",
  INVALID_CONFIG: "Invalid connection configuration",
  INVALID_ROUTING: "Invalid connection routing",
  EMAIL_POLL_FAILED: "Email poll failed",
  CALENDAR_SYNC_FAILED: "Calendar sync failed",
  OAUTH_RENEW_FAILED: "OAuth token renew failed",
} as const;