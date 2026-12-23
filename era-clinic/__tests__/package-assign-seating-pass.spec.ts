import { placeConfirmedWithinSeatingBudget } from "@/domain/sanatorium/package-assign-seating-pass";
import { placeConfirmedProcedures, type CabinScanBag } from "@/lib/treatment-planner.service";

jest.mock("@/lib/treatment-planner.service", () => {
  const actual = jest.requireActual("@/lib/treatment-planner.service");
  return { ...actual, placeConfirmedProcedures: jest.fn() };
});

const placeMock = placeConfirmedProcedures as jest.MockedFunction<typeof placeConfirmedProcedures>;

describe("placeConfirmedWithinSeatingBudget", () => {
  beforeEach(() => {
    placeMock.mockReset();
  });

  it("retries timeout misses inside one deadline", async () => {
    placeMock
      .mockResolvedValueOnce({
        placed: 1,
        placedIds: ["a"],
        missingCabinNames: [],
        failures: [
          {
            orderId: "b",
            procedureCode: "Y",
            procedureName: "Y",
            reason: "no_slot",
            hitAttemptCap: true,
          },
        ],
      })
      .mockResolvedValueOnce({
        placed: 1,
        placedIds: ["b"],
        missingCabinNames: [],
        failures: [],
      });

    const cabinBag: CabinScanBag = { deadlineMs: Date.now() + 60_000, seatingBudgetMs: 60_000 };
    const result = await placeConfirmedWithinSeatingBudget(["a", "b"], { cabinBag });
    expect(result.placed).toBe(2);
    expect(result.seatingContinued).toBe(true);
    expect(placeMock).toHaveBeenCalledTimes(2);
  });
});