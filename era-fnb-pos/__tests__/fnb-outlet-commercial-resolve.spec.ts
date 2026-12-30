jest.mock("@/lib/prisma", () => ({
  prisma: {
    outlet: {
      findFirst: jest.fn(),
    },
  },
}));

import { prisma } from "@/lib/prisma";
import { resolveFnbOutletForCommercialCode } from "@/lib/fnb-outlet-commercial-resolve";

describe("fnb-outlet-commercial-resolve", () => {
  beforeEach(() => {
    jest.mocked(prisma.outlet.findFirst).mockReset();
  });

  it("maps FNB-XUDMANI via ops code", async () => {
    jest.mocked(prisma.outlet.findFirst).mockResolvedValueOnce({
      id: "o1",
      code: "XUDMANI",
    } as never);
    const hit = await resolveFnbOutletForCommercialCode("org", "FNB-XUDMANI");
    expect(hit.ok).toBe(true);
    if (hit.ok) expect(hit.via).toBe("ops_code");
  });

  it("reports unmapped legacy ops code without silent skip", async () => {
    jest.mocked(prisma.outlet.findFirst).mockResolvedValue(null);
    const hit = await resolveFnbOutletForCommercialCode("org", "FNB-DISKO");
    expect(hit.ok).toBe(false);
    if (!hit.ok) expect(hit.reason).toBe("NO_FNB_OUTLET_FOR_COMMERCIAL");
  });
});