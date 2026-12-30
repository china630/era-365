/** @jest-environment node */

import {
  fetchFinanceBffSession,
  type SessionUserPayload,
} from "../lib/fetch-finance-bff-session";

const cachedUser: SessionUserPayload = {
  id: "user-1",
  email: "u@example.com",
  role: "OWNER",
  organizationId: "org-1",
};

function mockFetch(
  handlers: Array<(url: string, init?: RequestInit) => Response | Promise<Response>>,
): typeof fetch {
  let call = 0;
  return (async (input: RequestInfo | URL) => {
    const url = typeof input === "string" ? input : input.toString();
    const handler = handlers[call];
    call += 1;
    if (!handler) {
      throw new Error(`Unexpected fetch #${call}: ${url}`);
    }
    return handler(url);
  }) as typeof fetch;
}

describe("fetchFinanceBffSession", () => {
  it("does not report logged out when session 503 then refresh 503 (uses cached user)", async () => {
    const fetchFn = mockFetch([
      () => new Response(JSON.stringify({ error: "down" }), { status: 503 }),
      () => new Response(JSON.stringify({ error: "down" }), { status: 503 }),
    ]);
    const result = await fetchFinanceBffSession(fetchFn, () => cachedUser);
    expect(result.sessionStoreUnavailable).toBe(true);
    expect(result.authenticated).toBe(true);
    expect(result.user?.id).toBe("user-1");
  });

  it("sessionStoreUnavailable without cached user does not assert authenticated", async () => {
    const fetchFn = mockFetch([
      () => new Response(JSON.stringify({ error: "down" }), { status: 503 }),
    ]);
    const result = await fetchFinanceBffSession(fetchFn, () => null);
    expect(result.sessionStoreUnavailable).toBe(true);
    expect(result.authenticated).toBe(false);
    expect(result.user).toBeNull();
  });

  it("401 on refresh still logs out when no cached user", async () => {
    const fetchFn = mockFetch([
      () => new Response(JSON.stringify({ authenticated: false }), { status: 401 }),
      () => new Response(JSON.stringify({ authenticated: false }), { status: 401 }),
    ]);
    const result = await fetchFinanceBffSession(fetchFn, () => null);
    expect(result.sessionStoreUnavailable).toBeUndefined();
    expect(result.authenticated).toBe(false);
  });
});