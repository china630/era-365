/**
 * PR4 period checks / dashboard / outlets / CSV — Postgres integration.
 */
import { randomUUID } from "crypto";
import { runWithSatelliteTenant } from "@era/satellite-kit/tenancy/satellite-tenant-context";
import { prisma } from "@/lib/prisma";
import {
  checksPeriodReport,
  checksPeriodToCsv,
} from "@/lib/checks-period.service";
import {
  calendarDayBeforeYmd,
  deriveListStatus,
  formatCsvTextCell,
} from "@/lib/checks-period.pure";
import {
  dashboardPeriodReport,
  resolveDashboardRange,
} from "@/lib/dashboard-period.service";
import { resolveReportOutletForSession } from "@/lib/fnb-report-outlet-scope";
import { PERMISSIONS } from "@/lib/auth/permissions";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { validateOutletPublicSlug } from "@/lib/outlet-public-slug";
import { requestOrganizationId } from "@/lib/request-organization";

jest.mock("@/lib/request-organization", () => ({
  requestOrganizationId: jest.fn(),
}));

jest.mock("@/lib/fnb-org-profile", () => ({
  getFnbOrgProfile: async () => ({ businessDayStart: "05:00" }),
}));

const mockOrgId = jest.mocked(requestOrganizationId);

async function seedOutlet(organizationId: string, code: string) {
  return prisma.outlet.create({
    data: {
      organizationId,
      code,
      name: `Outlet ${code}`,
      capTill: true,
    },
  });
}

function managerSession(organizationId: string, permissions: string[]): SatelliteStaffSessionPayload {
  return {
    organizationId,
    agencyId: organizationId,
    staffId: randomUUID(),
    permissions,
    pin: false,
  } as SatelliteStaffSessionPayload;
}

describe("pr4 period reports integration", () => {
  it("partial move on paid CLOSED check stays CLOSED in revenue rollup", async () => {
    const organizationId = randomUUID();
    mockOrgId.mockReturnValue(organizationId);
    await runWithSatelliteTenant({ organizationId }, async () => {
      const outlet = await seedOutlet(organizationId, "A");
      const paidPartial = await prisma.ticket.create({
        data: {
          organizationId,
          outletId: outlet.id,
          status: "CLOSED",
          totalAzn: 25,
          subtotalAzn: 25,
          openedAt: new Date("2026-06-10T12:00:00.000Z"),
          closedAt: new Date("2026-06-10T13:00:00.000Z"),
          covers: 2,
        },
      });
      const target = await prisma.ticket.create({
        data: {
          organizationId,
          outletId: outlet.id,
          status: "OPEN",
          totalAzn: 5,
          subtotalAzn: 5,
          openedAt: new Date("2026-06-10T12:30:00.000Z"),
        },
      });
      await prisma.ticketLine.create({
        data: {
          organizationId,
          ticketId: target.id,
          description: "moved",
          qty: 1,
          unitPriceAzn: 5,
          movedFromTicketId: paidPartial.id,
        },
      });
      const listStatus = deriveListStatus({
        status: "CLOSED",
        mergedIntoTicketId: null,
        movedLinesFromCount: 1,
        totalAzn: 25,
      });
      expect(listStatus).toBe("CLOSED");

      const report = await checksPeriodReport({
        outletId: outlet.id,
        fromYmd: "2026-06-10",
        toYmd: "2026-06-10",
        tab: "closed",
        page: 1,
      });
      expect(report.totals.closedCount).toBeGreaterThanOrEqual(1);
      expect(report.totals.revenueAzn).toBeGreaterThanOrEqual(25);
    });
  });

  it("merged ticket excluded from dashboard closed revenue", async () => {
    const organizationId = randomUUID();
    mockOrgId.mockReturnValue(organizationId);
    await runWithSatelliteTenant({ organizationId }, async () => {
      const outlet = await seedOutlet(organizationId, "B");
      const target = await prisma.ticket.create({
        data: {
          organizationId,
          outletId: outlet.id,
          status: "OPEN",
          totalAzn: 10,
          subtotalAzn: 10,
          openedAt: new Date("2026-06-11T12:00:00.000Z"),
        },
      });
      await prisma.ticket.create({
        data: {
          organizationId,
          outletId: outlet.id,
          status: "CLOSED",
          mergedIntoTicketId: target.id,
          totalAzn: 15,
          subtotalAzn: 15,
          openedAt: new Date("2026-06-11T11:00:00.000Z"),
          closedAt: new Date("2026-06-11T11:30:00.000Z"),
        },
      });
      const dash = await dashboardPeriodReport({
        outletId: outlet.id,
        range: { fromYmd: "2026-06-11", toYmd: "2026-06-11", preset: "custom" },
      });
      expect(dash.cards.closedCount).toBe(0);
      expect(dash.cards.closedRevenueAzn).toBe(0);
    });
  });

  it("yesterday preset is a single calendar day before business today", async () => {
    const range = await resolveDashboardRange("yesterday");
    expect(range.fromYmd).toBe(range.toYmd);
    expect(range.preset).toBe("yesterday");
    const today = await resolveDashboardRange("today");
    expect(range.toYmd).toBe(calendarDayBeforeYmd(today.toYmd));
  });

  it("CSV export neutralizes formula payloads", async () => {
    const csv = checksPeriodToCsv([
      {
        id: "t1",
        dayNo: 1,
        openedAt: "2026-01-01T10:00:00.000Z",
        closedAt: null,
        outletCode: "=evil",
        outletName: "X",
        tableCode: null,
        waiterLabel: null,
        covers: 1,
        paymentMethod: null,
        discountAzn: 0,
        totalAzn: 1,
        status: "OPEN",
        listStatus: "OPEN",
        fiscalStatus: "NONE",
        hasDiscount: false,
        hasRefund: false,
      },
    ]);
    expect(csv).toContain("'=evil");
    expect(formatCsvTextCell("=cmd")).toMatch(/^'/);
  });

  it("resolveReportOutletForSession defaults first visible outlet for managers", async () => {
    const organizationId = randomUUID();
    await runWithSatelliteTenant({ organizationId }, async () => {
      const o1 = await seedOutlet(organizationId, "O1");
      const o2 = await seedOutlet(organizationId, "O2");
      const session = managerSession(organizationId, [
        PERMISSIONS.SCREEN_SALES,
        PERMISSIONS.OUTLET_BIND,
      ]);
      const resolved = await resolveReportOutletForSession({ session });
      expect(resolved.ok).toBe(true);
      if (resolved.ok) {
        expect([o1.id, o2.id]).toContain(resolved.outletId);
        expect(resolved.canPickOutlet).toBe(true);
      }
    });
  });

  it("validates public slug pattern", () => {
    expect(validateOutletPublicSlug("cafe-lab")).toBe("cafe-lab");
    expect(() => validateOutletPublicSlug("Bad Slug")).toThrow();
  });
});