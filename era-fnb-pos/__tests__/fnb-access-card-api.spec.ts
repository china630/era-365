import { randomBytes } from "node:crypto";

jest.mock("@/lib/prisma", () => ({
  prisma: {
    staffRoster: {
      findFirst: jest.fn(),
      update: jest.fn(),
    },
    satelliteAuditLog: { create: jest.fn() },
  },
}));

jest.mock("@/lib/satellite-audit", () => ({
  recordFbAudit: jest.fn(async () => undefined),
}));

jest.mock("@/lib/staff-outlet-access.service", () => ({
  hasStaffOutletAccess: jest.fn(async () => true),
}));

jest.mock("@/lib/staff-floor-pin-verify", () => ({
  denyUnknownStaffPin: jest.fn(async () => undefined),
  verifyStaffRosterPinWithOrchestrator: jest.fn(async () => ({ ok: true })),
}));

import { prisma } from "@/lib/prisma";
import { hashAccessCard } from "@/lib/access-card/hash";
import {
  authenticateStaffAccessCard,
  bindAccessCardToStaff,
  revokeAccessCardFromStaff,
} from "@/lib/access-card/service";

const ORG = "org-1";
const CARD = ";4111111111111111=25121010000000000000?";

function staff(partial: Record<string, unknown> = {}) {
  return {
    id: "staff-1",
    organizationId: ORG,
    staffCode: "C1",
    fullName: "Cashier",
    pinRole: "CASHIER",
    outletId: "out-1",
    active: true,
    pinLockedUntil: null,
    accessCardHash: hashAccessCard(ORG, "4111111111111111"),
    accessCardLast4: "1111",
    ...partial,
  };
}

describe("F&B access card API domain", () => {
  beforeEach(() => {
    process.env.AUTH_JWT_SECRET = randomBytes(24).toString("hex");
    jest.clearAllMocks();
  });

  it("logs in an active bound card", async () => {
    (prisma.staffRoster.findFirst as jest.Mock).mockResolvedValue(staff());
    const result = await authenticateStaffAccessCard({
      organizationId: ORG,
      outletId: "out-1",
      payload: CARD,
    });
    expect(result.ok).toBe(true);
  });

  it("rejects an unknown card", async () => {
    (prisma.staffRoster.findFirst as jest.Mock).mockResolvedValue(null);
    await expect(
      authenticateStaffAccessCard({ organizationId: ORG, outletId: "out-1", payload: CARD }),
    ).resolves.toEqual({ ok: false, status: 401, error: "CARD_UNKNOWN" });
  });

  it("rejects an inactive employee", async () => {
    (prisma.staffRoster.findFirst as jest.Mock).mockResolvedValue(staff({ active: false }));
    await expect(
      authenticateStaffAccessCard({ organizationId: ORG, outletId: "out-1", payload: CARD }),
    ).resolves.toEqual({ ok: false, status: 403, error: "STAFF_INACTIVE" });
  });

  it("respects pinLockedUntil", async () => {
    (prisma.staffRoster.findFirst as jest.Mock).mockResolvedValue(
      staff({ pinLockedUntil: new Date(Date.now() + 60_000) }),
    );
    await expect(
      authenticateStaffAccessCard({ organizationId: ORG, outletId: "out-1", payload: CARD }),
    ).resolves.toEqual({ ok: false, status: 429, error: "PIN_LOCKED" });
  });

  it("binds a card and stores only hash + last4", async () => {
    (prisma.staffRoster.findFirst as jest.Mock)
      .mockResolvedValueOnce(staff({ accessCardHash: null, accessCardLast4: null }))
      .mockResolvedValueOnce(null);
    (prisma.staffRoster.update as jest.Mock).mockResolvedValue({});
    const result = await bindAccessCardToStaff({
      organizationId: ORG,
      staffId: "staff-1",
      payload: CARD,
    });
    expect(result).toMatchObject({ ok: true, accessCardLast4: "1111", rebound: false });
    const data = (prisma.staffRoster.update as jest.Mock).mock.calls[0][0].data;
    expect(data.accessCardHash).toHaveLength(64);
    expect(JSON.stringify(data)).not.toContain("4111111111111111");
  });

  it("rebinds the same employee", async () => {
    (prisma.staffRoster.findFirst as jest.Mock)
      .mockResolvedValueOnce(staff())
      .mockResolvedValueOnce(staff());
    (prisma.staffRoster.update as jest.Mock).mockResolvedValue({});
    const result = await bindAccessCardToStaff({
      organizationId: ORG,
      staffId: "staff-1",
      payload: CARD,
    });
    expect(result).toMatchObject({ ok: true, rebound: true });
  });

  it("rejects a duplicate card on another employee", async () => {
    (prisma.staffRoster.findFirst as jest.Mock)
      .mockResolvedValueOnce(staff({ id: "staff-2", accessCardHash: null }))
      .mockResolvedValueOnce(staff({ id: "staff-1" }));
    await expect(
      bindAccessCardToStaff({ organizationId: ORG, staffId: "staff-2", payload: CARD }),
    ).resolves.toEqual({ ok: false, status: 409, error: "CARD_DUPLICATE" });
  });

  it("revokes a bound card", async () => {
    (prisma.staffRoster.findFirst as jest.Mock).mockResolvedValue(staff());
    (prisma.staffRoster.update as jest.Mock).mockResolvedValue({});
    await expect(
      revokeAccessCardFromStaff({ organizationId: ORG, staffId: "staff-1" }),
    ).resolves.toEqual({ ok: true, hasAccessCard: false });
    expect((prisma.staffRoster.update as jest.Mock).mock.calls[0][0].data).toEqual({
      accessCardHash: null,
      accessCardLast4: null,
      accessCardBoundAt: null,
    });
  });
});
