jest.mock("@era/satellite-kit/secrets", () => ({
  getSecret: () => "bridge-secret-at-least-16ch", // secrets-scan:allow test fixture POS_BRIDGE_SECRET
}));

const fetchMock = jest.fn(async () => ({
  ok: true,
  json: async () => [],
}));

global.fetch = fetchMock as unknown as typeof fetch;

jest.mock("@/lib/request-organization", () => ({
  requestOrganizationId: () => "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
}));

import { listInHouseGuests } from "@/lib/pms-bridge-client";

describe("listInHouseGuests bridge headers", () => {
  beforeEach(() => {
    fetchMock.mockClear();
    delete process.env.RETAIL_PMS_STUB;
    process.env.HOTEL_PMS_URL = "http://hotel-pms.test";
  });

  it("always sends x-era-organization-id", async () => {
    await listInHouseGuests("101");
    expect(fetchMock).toHaveBeenCalled();
    const [, init] = fetchMock.mock.calls[0] as [string, { headers: Record<string, string> }];
    expect(init.headers["x-era-organization-id"]).toBe(
      "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    );
  });
});