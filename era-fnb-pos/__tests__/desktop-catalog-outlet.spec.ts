import { resolveDesktopCatalogScope } from "@/lib/desktop-catalog-outlet";

jest.mock("@/lib/prisma", () => ({
  prisma: {
    outlet: { findMany: jest.fn() },
  },
}));

jest.mock("@/lib/outlet-capabilities", () => ({
  outletAllowsTill: (o: { capTill?: boolean; code: string }) =>
    o.capTill !== false && o.code !== "KITCHEN",
}));

import { prisma } from "@/lib/prisma";

describe("resolveDesktopCatalogScope", () => {
  beforeEach(() => jest.clearAllMocks());

  it("uses bound device outlet", async () => {
    const scope = await resolveDesktopCatalogScope("org", "out-bound");
    expect(scope).toEqual({ kind: "outlet", outletId: "out-bound" });
    expect(prisma.outlet.findMany).not.toHaveBeenCalled();
  });

  it("uses sole till outlet when device is unbound", async () => {
    (prisma.outlet.findMany as jest.Mock).mockResolvedValue([
      { id: "only", code: "KAFE", active: true, capTill: true },
    ]);
    const scope = await resolveDesktopCatalogScope("org", null);
    expect(scope).toEqual({ kind: "outlet", outletId: "only" });
  });

  it("serves org-wide catalog for multi-outlet unbound devices", async () => {
    (prisma.outlet.findMany as jest.Mock).mockResolvedValue([
      { id: "a", code: "A", active: true, capTill: true },
      { id: "b", code: "B", active: true, capTill: true },
    ]);
    const scope = await resolveDesktopCatalogScope("org", null);
    expect(scope).toEqual({ kind: "organization" });
  });
});