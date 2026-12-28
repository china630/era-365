/** Minimal Web `Request` shape for `auditMutation` / `clientIp` on Express Nest edges. */
export function nestExpressAuditWebRequest(
  getHeader: (name: string) => string | null | undefined,
): Request {
  return {
    headers: {
      get: (name: string) => getHeader(name) ?? null,
    },
  } as Request;
}