import {
  buildQtyParkLineKey,
  normalizeExternalSku,
  SatelliteSkuMappingService,
} from "./satellite-sku-mapping.service";
import { SatelliteQtyLineParkStatus } from "@erafinance/database";

describe("SatelliteSkuMappingService", () => {
  describe("normalizeExternalSku", () => {
    it("trims satellite codes", () => {
      expect(normalizeExternalSku("  SKU-1  ")).toBe("SKU-1");
    });
  });

  describe("buildQtyParkLineKey", () => {
    it("is stable per line index", () => {
      const base = {
        sourceKind: "HOTEL_DAY_DOCUMENT",
        sourceReference: "hotel-na:2026-12-01",
        purpose: "housekeeping",
        externalSku: "LINEN-X",
      };
      expect(buildQtyParkLineKey({ ...base, lineIndex: 0 })).not.toBe(
        buildQtyParkLineKey({ ...base, lineIndex: 1 }),
      );
    });
  });

  describe("parkUnknownQtyLine", () => {
    const prisma = {
      satelliteQtyLinePark: { create: jest.fn() },
    };
    const svc = new SatelliteSkuMappingService(
      prisma as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    );

    it("creates a pending park row", async () => {
      prisma.satelliteQtyLinePark.create.mockResolvedValue({ id: "p1" });
      const tx = prisma as never;
      const out = await svc.parkUnknownQtyLine(tx, {
        organizationId: "org-1",
        externalSku: "UNKNOWN-1",
        qty: 2,
        debitAccountCode: "731",
        purpose: "procedure_consumable",
        sourceKind: "CLINIC_DIRECT",
        sourceReference: "corr-1",
        lineKey: "CLINIC_DIRECT:corr-1:0:procedure_consumable:UNKNOWN-1",
      });
      expect(out.created).toBe(true);
      expect(prisma.satelliteQtyLinePark.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: SatelliteQtyLineParkStatus.PENDING,
            externalSku: "UNKNOWN-1",
          }),
        }),
      );
    });

  });

  describe("findProductForExternalSku", () => {
    it("resolves alias when direct sku misses", async () => {
      const tx = {
        product: {
          findFirst: jest.fn().mockResolvedValue(null),
        },
        satelliteProductSkuAlias: {
          findFirst: jest.fn().mockResolvedValue({
            product: { id: "prod-9", isService: false, deletedAt: null },
          }),
        },
      };
      const svc = new SatelliteSkuMappingService(
        {} as never,
        {} as never,
        {} as never,
        {} as never,
        {} as never,
      );
      const found = await svc.findProductForExternalSku(tx as never, "org-1", "EW-CODE");
      expect(found).toEqual({ id: "prod-9", isService: false });
    });
  });
});