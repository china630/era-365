import { buildKitchenRenderV1, payloadIsRelayPrintable } from "@/lib/kitchen-render-v1";
import { shouldAutoRetryPrintJob } from "@/lib/print-job-relay.service";
import { renderKitchenEscpos } from "@/lib/escpos/render-kitchen";

describe("kitchenRenderV1 encoding path", () => {
  it("keeps Azerbaijani and Cyrillic in the structured document", () => {
    const doc = buildKitchenRenderV1({
      tableCode: "01",
      waiter: "Əli",
      guests: 2,
      station: "MAIN",
      course: 1,
      void: false,
      reprint: false,
      copy: false,
      widthMm: 80,
      codePage: "CP857",
      locale: "az",
      lines: [
        {
          qty: 1,
          description: "Şorba ə Салат",
          notes: "soğansız",
          seatNo: 1,
          modifiers: [{ name: "Böyük" }],
        },
      ],
    });
    const json = JSON.stringify(doc);
    expect(json).toContain("ə");
    expect(json).toContain("Şorba");
    expect(json).toContain("Салат");
    expect(json).not.toContain("əğıöüşç");
    expect(doc.locale).toBe("az");
    expect(
      payloadIsRelayPrintable({
        printerId: "p1",
        kitchenRenderV1: doc,
      }),
    ).toBe(true);
  });

  it("does not append the printer probe line to kitchen ESC/POS", () => {
    const bytes = renderKitchenEscpos({
      tableCode: "01",
      waiter: "Ali",
      guests: 1,
      station: "MAIN",
      course: 0,
      void: false,
      reprint: false,
      copy: false,
      widthMm: 80,
      codePage: "UTF-8",
      lines: [
        {
          qty: 1,
          description: "Soup",
          notes: null,
          seatNo: null,
          modifiers: [],
        } as never,
      ],
    });
    expect(bytes.toString("utf8")).not.toContain("əğıöüşç");
  });

  it("does not auto-retry unknown or configuration failures", () => {
    const past = new Date(0);
    expect(
      shouldAutoRetryPrintJob({
        autoRetryCount: 0,
        lastError: "print_outcome_unknown",
        nextAutoRetryAt: past,
      }),
    ).toBe(false);
    expect(
      shouldAutoRetryPrintJob({
        autoRetryCount: 0,
        lastError: "Printer relay not configured",
        nextAutoRetryAt: past,
      }),
    ).toBe(false);
  });
});
