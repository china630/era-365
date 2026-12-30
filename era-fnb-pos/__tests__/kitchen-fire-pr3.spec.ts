import {
  deliveryModeUsesPrint,
  deliveryModeUsesScreen,
} from "@/lib/kitchen-delivery-mode.pure";
import { desktopUsesServerKitchenFire } from "@/lib/kitchen-fire.pure";
import { buildKitchenTicketPayload } from "@/lib/kitchen-ticket-payload";

describe("kitchen fire PR3", () => {
  it("maps delivery modes to screen and print channels", () => {
    expect(deliveryModeUsesScreen("SCREEN")).toBe(true);
    expect(deliveryModeUsesScreen("BOTH")).toBe(true);
    expect(deliveryModeUsesScreen("PRINT")).toBe(false);
    expect(deliveryModeUsesPrint("PRINT")).toBe(true);
    expect(deliveryModeUsesPrint("BOTH")).toBe(true);
  });

  it("enables server-owned kitchen print from desktop 0.2+", () => {
    expect(desktopUsesServerKitchenFire("0.1.5")).toBe(false);
    expect(desktopUsesServerKitchenFire("0.2.0")).toBe(true);
    expect(desktopUsesServerKitchenFire("1.0.0")).toBe(true);
  });

  it("builds kitchen ticket payload without prices", () => {
    const payload = buildKitchenTicketPayload({
      batchId: "batch-1",
      deliveryMode: "BOTH",
      source: "web",
      copy: false,
      ticket: {
        id: "t1",
        waiterLabel: "Waiter",
        outlet: { code: "KAFE", name: "Kafe" },
        table: { code: "12", hall: null },
      } as never,
      lines: [
        {
          id: "l1",
          description: "Soup",
          qty: 2,
          courseNumber: 1,
          notes: null,
          seatNo: 1,
          menuItem: { station: "MAIN" },
          modifiers: [{ name: "No salt" } as never],
        } as never,
      ],
    });
    expect(payload.copy).toBe(false);
    expect(payload.lines).toHaveLength(1);
    expect(JSON.stringify(payload)).not.toMatch(/unitPrice|AZN/);
    expect(payload.locale).toBe("az");
  });
});