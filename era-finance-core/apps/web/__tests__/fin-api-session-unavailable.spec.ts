/** @jest-environment node */

import {
  performRefresh,
  finFetch,
  recoverFinanceStaffSessionAfter401,
  ensureFinSession,
  notifyFinSessionExpired,
  resetFinSessionExpiredLatchForTests,
  subscribeFinSession,
} from "../lib/fin-api";

function mockFetchSequence(
  handlers: Array<() => Response | Promise<Response>>,
): typeof fetch {
  let i = 0;
  return (async () => {
    const h = handlers[i];
    i += 1;
    if (!h) throw new Error(`unexpected fetch #${i}`);
    return h();
  }) as typeof fetch;
}

describe("fin-api session unavailable", () => {
  beforeEach(() => {
    resetFinSessionExpiredLatchForTests();
    (global as { window?: object }).window = global as unknown as Window & typeof globalThis;
    global.fetch = mockFetchSequence([]) as typeof fetch;
  });

  it("performRefresh returns unavailable on 503 without notifying expiry", async () => {
    let expired = false;
    subscribeFinSession({ onExpired: () => { expired = true; } });
    global.fetch = mockFetchSequence([
      () => new Response(JSON.stringify({ error: "down" }), { status: 503 }),
    ]);
    await expect(performRefresh()).resolves.toBe("unavailable");
    expect(expired).toBe(false);
  });

  it("finFetch does not retry upstream 401 when refresh is unavailable", async () => {
    let expired = false;
    subscribeFinSession({ onExpired: () => { expired = true; } });
  global.fetch = mockFetchSequence([
      () => new Response(null, { status: 401 }),
      () => new Response(JSON.stringify({ error: "down" }), { status: 503 }),
    ]);
    const res = await finFetch("/v1/subscription", { method: "GET" });
    expect(res.status).toBe(503);
    expect(expired).toBe(false);
  });

  it("recoverFinanceStaffSessionAfter401 returns unavailable when refresh 503", async () => {
    global.fetch = mockFetchSequence([
      () => new Response(JSON.stringify({ authenticated: false }), { status: 401 }),
      () => new Response(JSON.stringify({ error: "down" }), { status: 503 }),
    ]);
    await expect(recoverFinanceStaffSessionAfter401()).resolves.toBe("unavailable");
  });

  it("performRefresh failed on 401 still notifies expiry", async () => {
    let expired = false;
    subscribeFinSession({ onExpired: () => { expired = true; } });
    global.fetch = mockFetchSequence([
      () => new Response(JSON.stringify({ authenticated: false }), { status: 401 }),
    ]);
    await expect(performRefresh()).resolves.toBe("failed");
    expect(expired).toBe(true);
  });

  it("ensureFinSession returns unavailable when session endpoint is 503", async () => {
    global.fetch = mockFetchSequence([
      () => new Response(JSON.stringify({ error: "down" }), { status: 503 }),
    ]);
    await expect(ensureFinSession()).resolves.toBe("unavailable");
  });
});