import { FnbOutletMaterializeService } from "./fnb-outlet-materialize.service";

describe("FnbOutletMaterializeService", () => {
  const fetchMock = jest.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    global.fetch = fetchMock as typeof fetch;
    process.env.SATELLITE_EVENT_SERVICE_TOKEN = "test-token";
    process.env.FNB_POS_API_URL = "http://fnb-pos:3202";
  });

  it("skips non-F&B satellite keys", async () => {
    const svc = new FnbOutletMaterializeService(
      { resolveEndpoint: jest.fn() } as never,
      { get: () => "test-token" } as never,
    );
    await svc.materializeOutlet({
      organizationId: "org-1",
      satelliteKey: "industry_retail",
      code: "R1",
      name: "Retail",
      status: "ACTIVE",
    } as never);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("posts upsert payload for F&B outlets", async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ id: "x" }) });
    const svc = new FnbOutletMaterializeService(
      { resolveEndpoint: jest.fn().mockResolvedValue(null) } as never,
      { get: () => "test-token" } as never,
    );
    await svc.materializeOutlet({
      organizationId: "org-1",
      satelliteKey: "industry_fnb_pos",
      code: "FNB-XUDMANI",
      name: "Xudmani",
      status: "ACTIVE",
    } as never);
    expect(fetchMock).toHaveBeenCalledWith(
      "http://fnb-pos:3202/api/internal/v1/commercial-outlets/upsert",
      expect.objectContaining({
        method: "POST",
        body: expect.stringContaining("FNB-XUDMANI"),
      }),
    );
  });
});