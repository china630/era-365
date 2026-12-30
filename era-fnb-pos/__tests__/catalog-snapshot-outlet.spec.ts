const assertPinMock = jest.fn();

jest.mock("@/lib/outlet-session-scope", () => ({
  assertPinSessionOutletAccess: (...args: unknown[]) => assertPinMock(...args),
}));

import { resolveCatalogSnapshotOutletScope } from "@/lib/catalog-snapshot-scope";

describe("resolveCatalogSnapshotOutletScope", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    assertPinMock.mockResolvedValue(null);
  });

  it("requires outletId for password sessions", async () => {
    const result = await resolveCatalogSnapshotOutletScope({ pin: false } as never, "");
    expect(result).toEqual({
      ok: false,
      status: 400,
      error: "outletId required for catalog snapshot",
    });
  });

  it("allows password session for any requested outlet id", async () => {
    const result = await resolveCatalogSnapshotOutletScope(
      { pin: false, organizationId: "org-1" } as never,
      "out-b",
    );
    expect(result).toEqual({ ok: true, outletId: "out-b" });
    expect(assertPinMock).not.toHaveBeenCalled();
  });

  it("allows PIN session for assigned outlet", async () => {
    const session = { pin: true, sub: "s1", organizationId: "org-1", outletId: "out-a" };
    const result = await resolveCatalogSnapshotOutletScope(session as never, "out-a");
    expect(result).toEqual({ ok: true, outletId: "out-a" });
    expect(assertPinMock).toHaveBeenCalledWith(session, "out-a");
  });

  it("denies PIN session for another outlet", async () => {
    assertPinMock.mockResolvedValueOnce({ error: "Forbidden", status: 403 });
    const session = { pin: true, sub: "s1", organizationId: "org-1", outletId: "out-a" };
    const result = await resolveCatalogSnapshotOutletScope(session as never, "out-b");
    expect(result).toEqual({ ok: false, status: 403, error: "Forbidden" });
  });
});