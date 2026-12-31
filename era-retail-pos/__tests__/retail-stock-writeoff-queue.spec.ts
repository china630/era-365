jest.mock("@/lib/prisma", () => ({
  prisma: {
    retailStockWriteOffRecord: { upsert: jest.fn() },
  },
}));

jest.mock("@/lib/stock-write-off/stock-write-off-timing.service", () => ({
  resolveRetailStockWriteOffTiming: jest.fn(),
}));

import { prisma } from "@/lib/prisma";
import { resolveRetailStockWriteOffTiming } from "@/lib/stock-write-off/stock-write-off-timing.service";
import { upsertRetailStockWriteOffOnPay } from "@/lib/stock-write-off/stock-write-off-queue.service";

const resolveMock = resolveRetailStockWriteOffTiming as jest.MockedFunction<
  typeof resolveRetailStockWriteOffTiming
>;

describe("retail stock write-off queue", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("marks LEGACY_PAY rows when no orchestrator policy", async () => {
    resolveMock.mockResolvedValue({ effective: "LEGACY_PAY", hasOrchestratorPolicy: false });
    await upsertRetailStockWriteOffOnPay({
      organizationId: "org-1",
      receiptId: "r1",
      lines: [{ id: "l1", plu: "SKU1", qty: 2 }],
    });
    expect(prisma.retailStockWriteOffRecord.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({ status: "LEGACY_PAY_MARKED", sku: "SKU1" }),
      }),
    );
  });
});