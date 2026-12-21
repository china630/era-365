import { publicKitchenRoute, validateKitchenRoute } from "@/lib/services/fnb-desktop.service";

describe("fnb desktop kitchen routing", () => {
  it("rejects an unknown document type and a copy count outside 1..5", () => {
    expect(validateKitchenRoute({ documentType: "PRECHECK", printerId: "p1", copies: 1 }).ok).toBe(false);
    expect(validateKitchenRoute({ documentType: "KITCHEN_TICKET", printerId: "", copies: 1 }).ok).toBe(false);
    expect(validateKitchenRoute({ documentType: "KITCHEN_TICKET", printerId: "p1", copies: 9 }).ok).toBe(false);
    const ok = validateKitchenRoute({ documentType: "BAR_TICKET", printerId: "bar1", copies: 2 });
    expect(ok.ok && ok.body.copies).toBe(2);
  });

  it("normalizes empty override fields", () => {
    expect(
      publicKitchenRoute({
        documentType: "KITCHEN_TICKET",
        station: null,
        categoryId: null,
        printerId: "k1",
        copies: 0,
        hallId: null,
        deviceId: null,
      }),
    ).toEqual({
      documentType: "KITCHEN_TICKET",
      station: "",
      categoryId: "",
      printerId: "k1",
      copies: 1,
      hallId: "",
      deviceId: "",
    });
  });
});
