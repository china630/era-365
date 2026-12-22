import {
  fiscalMetadataFromOutcome,
  parseStoredFiscalMetadata,
} from "@/lib/fiscal-receipt-metadata";

describe("fiscal receipt metadata", () => {
  it("keeps vendor-blind ids from a kit sale outcome", () => {
    expect(
      fiscalMetadataFromOutcome({
        receiptId: "LONG-1",
        fiscalMetadata: {
          longId: "LONG-1",
          shortId: "S1",
          documentNumber: "1",
          shiftNumber: "4",
          intRef: "receipt-1",
        },
      }),
    ).toEqual({
      longId: "LONG-1",
      shortId: "S1",
      documentNumber: "1",
      shiftNumber: "4",
      intRef: "receipt-1",
    });
  });

  it("returns undefined for skipped fiscal outcomes", () => {
    expect(
      fiscalMetadataFromOutcome({ skipped: true, reason: "recorded_no_device" }),
    ).toBeUndefined();
  });

  it("parses stored JSON and ignores empty objects", () => {
    expect(parseStoredFiscalMetadata({ longId: "L", extra: "nope" })).toEqual({
      longId: "L",
    });
    expect(parseStoredFiscalMetadata({})).toBeNull();
  });
});
