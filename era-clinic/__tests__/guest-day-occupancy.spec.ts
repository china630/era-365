import {
  guestDayOccupancyStatusOr,
  occupancyNotInIds,
  orderOccupiesSameDay,
} from "@/domain/planning/guest-day-occupancy";
import { unpaidExtraVisibleOnPlanWhere } from "@/domain/sanatorium/extra-procedure-route";

describe("guestDayOccupancyStatusOr", () => {
  it("counts every PENDING_PAY and PROPOSED toward the guest day", () => {
    const or = guestDayOccupancyStatusOr();
    expect(or).toEqual(
      expect.arrayContaining([
        { status: "PENDING_PAY" },
        { status: "PROPOSED" },
      ]),
    );
    expect(or.some((row) => "resourceId" in row)).toBe(false);
  });
});

describe("orderOccupiesSameDay", () => {
  it("ignores a PROPOSED hold that has no cabin", () => {
    expect(orderOccupiesSameDay({ status: "PROPOSED", resourceId: null })).toBe(false);
    expect(orderOccupiesSameDay({ status: "PROPOSED" })).toBe(false);
    expect(orderOccupiesSameDay({ status: "PROPOSED", resourceId: "cabin-1" })).toBe(true);
    expect(orderOccupiesSameDay({ status: "SCHEDULED", resourceId: "cabin-1" })).toBe(true);
    expect(orderOccupiesSameDay({ status: "NO_SHOW", resourceId: null })).toBe(true);
  });
});

describe("occupancyNotInIds", () => {
  it("merges pin batch ids with leftover day-series stubs so leftovers cannot same_day-bite", () => {
    expect(occupancyNotInIds(["pin-a"], ["leftover-b", "pin-a"])).toEqual([
      "pin-a",
      "leftover-b",
    ]);
    expect(occupancyNotInIds(["only-pin"])).toEqual(["only-pin"]);
  });
});

describe("unpaidExtraVisibleOnPlanWhere", () => {
  it("keeps FIXED unpaid off Plan until a cabin is held", () => {
    const where = unpaidExtraVisibleOnPlanWhere();
    expect(where.status).toBe("PENDING_PAY");
    expect(where.inPackage).toBe(false);
    expect(where.OR).toEqual(
      expect.arrayContaining([
        { resourceId: { not: null } },
        { schedulingMode: "OPEN" },
      ]),
    );
  });
});
