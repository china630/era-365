import { FiscalOrgSettingsService } from "./fiscal-org-settings.service";

describe("FiscalOrgSettingsService", () => {
  const prisma = {
    organization: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("returns defaults when settings.fiscal is missing", async () => {
    prisma.organization.findUnique.mockResolvedValue({ settings: {} });
    const svc = new FiscalOrgSettingsService(prisma as never);
    await expect(svc.get("org-1")).resolves.toEqual({
      depositFiscalMode: "ORDINARY_SALE",
      mixedTenderReceiptMode: "PER_TENDER",
    });
  });

  it("patches fiscal blob inside organization.settings", async () => {
    prisma.organization.findUnique.mockResolvedValue({ settings: { other: true } });
    prisma.organization.update.mockResolvedValue({});
    const svc = new FiscalOrgSettingsService(prisma as never);
    await svc.patch("org-1", { depositFiscalMode: "PREPAY_RECEIPT" });
    expect(prisma.organization.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          settings: expect.objectContaining({
            fiscal: expect.objectContaining({ depositFiscalMode: "PREPAY_RECEIPT" }),
          }),
        }),
      }),
    );
  });
});