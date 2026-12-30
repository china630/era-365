import { prisma } from "@/lib/prisma";
import { resolveActiveStaffByLogin } from "@/lib/staff-roster-login";

jest.mock("@/lib/prisma", () => ({
  prisma: {
    user: { findMany: jest.fn() },
    staffRoster: { findFirst: jest.fn() },
  },
}));

describe("resolveActiveStaffByLogin", () => {
  beforeEach(() => jest.clearAllMocks());

  it("matches login case-insensitively via cpEmploymentId", async () => {
    (prisma.user.findMany as jest.Mock).mockResolvedValue([
      { id: "u1", login: "Anar-1983", cpEmploymentId: "emp-1" },
    ]);
    (prisma.staffRoster.findFirst as jest.Mock).mockResolvedValue({
      id: "s1",
      active: true,
      staffCode: "W1",
      outletId: "o1",
    });
    const result = await resolveActiveStaffByLogin("org-1", "  anar-1983 ");
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.staff.id).toBe("s1");
  });

  it("returns AMBIGUOUS when multiple users match", async () => {
    (prisma.user.findMany as jest.Mock).mockResolvedValue([
      { id: "u1", login: "x", cpEmploymentId: "e1" },
      { id: "u2", login: "X", cpEmploymentId: "e2" },
    ]);
    const result = await resolveActiveStaffByLogin("org-1", "x");
    expect(result).toEqual({ ok: false, reason: "AMBIGUOUS" });
  });
});