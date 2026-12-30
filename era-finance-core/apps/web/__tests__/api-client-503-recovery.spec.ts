/** @jest-environment node */

import { apiFetch } from "../lib/api-client";
import { USER_KEY } from "../lib/session-keys";

jest.mock("../lib/fin-api", () => ({
  recoverFinanceStaffSessionAfter401: jest.fn(),
}));

import { recoverFinanceStaffSessionAfter401 } from "../lib/fin-api";

const sessionStore = new Map<string, string>();

describe("apiFetch 401 recovery", () => {
  beforeEach(() => {
    (recoverFinanceStaffSessionAfter401 as jest.Mock).mockReset();
    sessionStore.clear();
    const location = { replace: jest.fn(), pathname: "/home" };
    const storage = {
      getItem: (k: string) => sessionStore.get(k) ?? null,
      setItem: (k: string, v: string) => sessionStore.set(k, v),
      removeItem: (k: string) => sessionStore.delete(k),
      clear: () => sessionStore.clear(),
      key: () => null,
      length: 0,
    };
    (global as { window?: Window; sessionStorage?: Storage }).window = {
      sessionStorage: storage,
      location,
      dispatchEvent: jest.fn(),
    } as unknown as Window;
    global.sessionStorage = storage as Storage;
  });

  it("returns 503 without redirect when staff session recovery is unavailable", async () => {
    (recoverFinanceStaffSessionAfter401 as jest.Mock).mockResolvedValue("unavailable");
    global.fetch = jest.fn(async () => new Response(null, { status: 401 })) as typeof fetch;
    sessionStore.set(USER_KEY, JSON.stringify({ id: "u1", email: "a@b.c" }));

    const res = await apiFetch("/api/auth/me");
    expect(res.status).toBe(503);
    expect((window.location.replace as jest.Mock)).not.toHaveBeenCalled();
  });

  it("redirects to login when recovery reports logout", async () => {
    (recoverFinanceStaffSessionAfter401 as jest.Mock).mockResolvedValue("logout");
    global.fetch = jest.fn(async () => new Response(null, { status: 401 })) as typeof fetch;

    await apiFetch("/api/auth/me");
    expect((window.location.replace as jest.Mock)).toHaveBeenCalledWith("/login");
  });
});