/** @jest-environment node */

const fetchMock = jest.fn();
global.fetch = fetchMock as unknown as typeof fetch;

jest.mock("@era/satellite-kit/secrets", () => ({
  getSecret: (name: string) => (name === "POS_BRIDGE_SECRET" ? "bridge-secret" : ""),
}));

jest.mock("../src/lib/request-organization", () => ({
  requestOrganizationId: () => "00000000-0000-4000-8000-00000000aaaa",
}));

import {
  assertNoOpenFnbTicketsForNightAudit,
  listFnbOpenTicketsForNightAudit,
} from "../src/lib/services/pms-bridge.service";

describe("night audit F&B open-check gate (§28.4)", () => {
  const prevUrl = process.env.FNB_POS_URL;

  beforeEach(() => {
    fetchMock.mockReset();
    process.env.FNB_POS_URL = "http://127.0.0.1:3999";
  });

  afterAll(() => {
    if (prevUrl === undefined) delete process.env.FNB_POS_URL;
    else process.env.FNB_POS_URL = prevUrl;
  });

  it("blocks when open checks exist", async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        open: [
          {
            ticketId: "t1",
            ticketNo: "42",
            outletCode: "NAFTANI",
            status: "OPEN",
          },
        ],
      }),
    });
    await expect(assertNoOpenFnbTicketsForNightAudit()).rejects.toThrow(/Open F&B checks/);
  });

  it("blocks when F&B is unreachable", async () => {
    fetchMock.mockRejectedValue(new Error("network"));
    const live = await listFnbOpenTicketsForNightAudit();
    expect(live.ok).toBe(false);
    await expect(assertNoOpenFnbTicketsForNightAudit()).rejects.toThrow(/Could not verify/);
  });

  it("passes when no open checks", async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ open: [] }) });
    await expect(assertNoOpenFnbTicketsForNightAudit()).resolves.toBeUndefined();
  });
});