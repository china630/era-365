/**
 * Shell-parity API mock: EventSource (Accept: text/event-stream, or
 * /api/realtime/*) must not receive application/json. Chromium logs a MIME
 * error and aborts when the type is not text/event-stream.
 *
 * The body is an SSE comment plus a long retry. route.fulfill() ends the
 * stream; without retry the browser reconnects every 3s for the whole shot.
 */

export const SHELL_PARITY_SSE_BODY = ": ok\nretry: 86400000\n\n";

export function isShellParitySseRequest({ pathname, method, accept }) {
  if (String(method ?? "GET").toUpperCase() !== "GET") return false;
  const path = String(pathname ?? "");
  const header = String(accept ?? "").toLowerCase();
  if (header.includes("text/event-stream")) return true;
  return path === "/api/realtime" || path.startsWith("/api/realtime/");
}

export function shellParitySseFulfillment() {
  return {
    status: 200,
    contentType: "text/event-stream; charset=utf-8",
    body: SHELL_PARITY_SSE_BODY,
  };
}
