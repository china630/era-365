import { outletToPrintOverlay } from "@/lib/org-print-overlay";

const getCachedOrgProfile = jest.fn(() => ({ legalName: "Test Org" }));
jest.mock("@era/satellite-kit", () => ({
  getCachedOrgProfile: (...args: unknown[]) => getCachedOrgProfile(...args),
  resolvePrintContacts: ({
    org,
    outlet,
  }: {
    org: { legalName?: string } | null;
    outlet: { name?: string } | null;
  }) => ({
    legalName: org?.legalName ?? null,
    outletName: outlet?.name ?? null,
  }),
}));

import { resolveRetailPrintContacts } from "@/lib/org-print-contacts";

describe("Retail outlet print overlay (CP-ORG-PROFILE-01 Track C)", () => {
  beforeEach(() => {
    getCachedOrgProfile.mockClear();
    getCachedOrgProfile.mockReturnValue({ legalName: "Test Org" });
  });

  it("maps outlet contact columns to kit overlay shape", () => {
    expect(
      outletToPrintOverlay({
        name: "Shop 1",
        phone: "+994551111111",
        email: null,
        address: "Nizami",
        website: null,
      }),
    ).toEqual({
      name: "Shop 1",
      phone: "+994551111111",
      email: null,
      address: "Nizami",
      website: null,
    });
  });

  it("returns null for missing outlet", () => {
    expect(outletToPrintOverlay(null)).toBeNull();
  });

  it("resolveRetailPrintContacts uses explicit organizationId for org profile cache", () => {
    const orgId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    const chrome = resolveRetailPrintContacts(null, orgId);
    expect(getCachedOrgProfile).toHaveBeenCalledWith(orgId);
    expect(chrome.hasOrgProfile).toBe(true);
  });
});