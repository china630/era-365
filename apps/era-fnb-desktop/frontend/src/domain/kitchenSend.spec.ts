import { describe, expect, it } from "vitest";
import { lineSendableNow, ticketHasSendableUnsent } from "./kitchenSend";
import type { FloorView } from "../bindings/types";

const floor: FloorView = {
  halls: [],
  tables: [],
  tickets: [
    {
      id: "t1",
      tableId: "tb1",
      tableCode: "T1",
      hallId: "h1",
      status: "OPEN",
      waiter: "Ali",
      guests: 2,
      openedAt: "",
      discountPercent: 0,
      totalAzn: 10,
      precheck: false,
      quick: false,
      lines: [
        {
          id: "hold",
          description: "Tea",
          qty: 1,
          unitPriceAzn: 2,
          notes: "",
          seatNo: 0,
          courseNumber: 0,
          kitchenStatus: "NEW",
          menuItemPlu: "T",
          modifiers: [],
        },
        {
          id: "send",
          description: "Soup",
          qty: 1,
          unitPriceAzn: 5,
          notes: "",
          seatNo: 1,
          courseNumber: 1,
          kitchenStatus: "NEW",
          menuItemPlu: "S",
          modifiers: [],
        },
      ],
    },
  ],
  conflicts: [],
  catalog: { categories: [] },
};

describe("kitchenSend", () => {
  it("treats course 0 holds as not sendable now", () => {
    expect(lineSendableNow(floor.tickets[0].lines[0])).toBe(false);
    expect(lineSendableNow(floor.tickets[0].lines[1])).toBe(true);
  });

  it("opens staff switch when only holds remain", () => {
    expect(ticketHasSendableUnsent(floor, "t1")).toBe(true);
    const afterSend: FloorView = {
      ...floor,
      tickets: [
        {
          ...floor.tickets[0],
          lines: floor.tickets[0].lines.map((line) =>
            line.id === "send" ? { ...line, kitchenStatus: "FIRED" } : line,
          ),
        },
      ],
    };
    expect(ticketHasSendableUnsent(afterSend, "t1")).toBe(false);
  });
});