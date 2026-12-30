/** Desktop shift, X/Z, and gün sonu. Reuses stage-1 shift and day-close services. */
import { prisma } from "@/lib/prisma";
import { PERMISSIONS, type Permission } from "@/lib/auth/permissions";
import { sessionHasFnbPermission } from "@/lib/auth/permission-check";
import type { SatelliteSessionPayload } from "@era/satellite-kit";
import { cashDrawerForShift } from "@/lib/cash-drawer";
import {
  countShiftCloseBlockers,
  createPosCashDrop,
  finalizePosShiftClose,
  findOpenPosShiftForOutlet,
} from "@/lib/shift.service";
import { manualOpenPosShiftForOutlet } from "@/lib/open-shift";
import { getFnbSettingsBundle } from "@/lib/fnb-settings";
import {
  createCardSettlement,
  getOrDraftDayClose,
  upsertDayCloseDraft,
} from "@/lib/services/day-close.service";
import { buildShiftXReport } from "@/lib/shift-x-report";
import { requestFiscalZ } from "@/lib/shift-fiscal-z";
import { recordFbAudit } from "@/lib/satellite-audit";
import { sessionActorName } from "@/lib/session";
import { outletAllowsTill } from "@/lib/outlet-capabilities";
import { assertFbRevenueChannel, dispatchFbShiftClosed } from "@/lib/fb-finance-events";
import { SATELLITE_FB_SHIFT_CLOSED } from "@era/contracts";
import { reportPosShiftStatus } from "@/lib/pms-bridge-client";

type Staff = SatelliteSessionPayload | null;

export type DesktopShiftResult =
  | { ok: true; status: number; body: Record<string, unknown> }
  | { ok: false; status: number; body: Record<string, unknown> };

function denied(session: Staff, permission: Permission): DesktopShiftResult | null {
  if (!session) return { ok: false, status: 401, body: { error: "Staff session required", code: "STAFF_REQUIRED" } };
  if (
    !sessionHasFnbPermission(
      {
        login: session.login ?? "",
        email: session.email,
        role: session.role ?? "",
        permissions: session.permissions,
        isOwner: session.isOwner,
        pin: session.pin,
      },
      permission,
    )
  ) {
    return { ok: false, status: 403, body: { error: "Forbidden", code: "FORBIDDEN" } };
  }
  return null;
}

function str(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

function num(v: unknown, fallback = 0): number {
  return typeof v === "number" && Number.isFinite(v) ? v : fallback;
}

export async function desktopShiftSnapshot(organizationId: string, outletId: string | null) {
  if (!outletId) return { status: "NONE", shift: null, drawer: null, xReport: null };
  const shift = await findOpenPosShiftForOutlet(outletId);
  const settings = await getFnbSettingsBundle({ org: organizationId, outlet: outletId });
  const reconcileMode = settings["payments.bankSlipReconcileMode"];
  if (!shift) {
    return { status: "NONE", shift: null, drawer: null, xReport: null, reconcileMode, blockers: { openTickets: 0, pendingHub: 0, blocked: false } };
  }
  const drawer = await cashDrawerForShift(shift);
  const xReport = await buildShiftXReport(organizationId, shift.id);
  const blockers = await countShiftCloseBlockers(outletId);
  const settlements = await prisma.shiftCardSettlement.findMany({
    where: { organizationId, shiftId: shift.id },
    orderBy: { at: "asc" },
  });
  const cardPayments = await prisma.ticketPayment.findMany({
    where: { organizationId, method: "CARD", status: "APPROVED", ticket: { shiftId: shift.id, status: "CLOSED" } },
    select: { id: true, amountAzn: true, rrn: true },
    orderBy: { createdAt: "asc" },
  });
  return {
    status: "OPEN",
    shift: {
      id: shift.id,
      openedAt: shift.openedAt.toISOString(),
      openingCash: Number(shift.openingCash),
      openedBy: shift.openedBy,
      fiscalDeviceId: shift.fiscalDeviceId,
    },
    drawer,
    xReport,
    reconcileMode,
    blockers,
    settlements: settlements.map((row) => ({
      id: row.id,
      terminalLabel: row.terminalLabel,
      ourTotalAzn: Number(row.ourTotalAzn),
      terminalTotalAzn: Number(row.terminalTotalAzn),
      count: row.count,
      varianceAzn: Number(row.varianceAzn),
    })),
    cardSlips:
      reconcileMode === "PER_SLIP"
        ? cardPayments.map((row) => ({ id: row.id, amountAzn: Number(row.amountAzn), operationRef: row.rrn }))
        : [],
  };
}

export async function desktopDayClose(organizationId: string, shiftId: string, cashierName: string) {
  const shift = await prisma.posShift.findFirst({ where: { id: shiftId, organizationId } });
  if (!shift) return null;
  const sheet = await getOrDraftDayClose(organizationId, shiftId, cashierName);
  const xReport = await buildShiftXReport(organizationId, shiftId);
  return { printSheet: sheet, xReport, hotelFiscalNote: xReport?.hotelFiscalNote ?? "" };
}

export async function applyDesktopShiftOp(input: {
  organizationId: string;
  outletId: string | null;
  session: Staff;
  kind: string;
  payload: Record<string, unknown>;
}): Promise<DesktopShiftResult | null> {
  const kind = input.kind;
  if (!kind.startsWith("shift.")) return null;

  if (kind === "shift.open") {
    const block = denied(input.session, PERMISSIONS.SHIFTS_OPEN);
    if (block) return block;
    if (!input.outletId) return { ok: false, status: 400, body: { error: "Outlet is required" } };
    const outlet = await prisma.outlet.findFirst({ where: { id: input.outletId, organizationId: input.organizationId } });
    if (!outlet) return { ok: false, status: 404, body: { error: "Outlet not found" } };
    if (!outletAllowsTill(outlet)) {
      return { ok: false, status: 400, body: { error: "Outlet has no till capability", code: "OUTLET_NO_TILL" } };
    }
    const openingCash = Math.max(0, num(input.payload.openingCash, 0));
    const fiscalDeviceId = str(input.payload.fiscalDeviceId) || null;
    const bankTerminalId = str(input.payload.bankTerminalId) || null;
    const { shift, created, floatApplied } = await manualOpenPosShiftForOutlet({
      outletId: outlet.id,
      organizationId: input.organizationId,
      outletCode: outlet.code,
      openingCash,
      openedBy: sessionActorName(input.session),
      fiscalDeviceId,
      bankTerminalId,
    });
    if (!created && !floatApplied) {
      return { ok: true, status: 200, body: { shiftId: shift.id, reused: true } };
    }
    if (created) {
      await reportPosShiftStatus({
        outletCode: outlet.code,
        status: "OPEN",
        shiftId: shift.id,
      });
    }
    await recordFbAudit(
      { userId: input.session?.sub },
      "PosShift",
      shift.id,
      "OPEN",
      {
        openingCash: Number(shift.openingCash),
        outletId: outlet.id,
        floatAppliedToAutoShift: floatApplied,
      },
    );
    return {
      ok: true,
      status: created ? 201 : 200,
      body: { shiftId: shift.id, openingCash: Number(shift.openingCash), reused: !created },
    };
  }

  if (kind === "shift.cashIn" || kind === "shift.cashOut") {
    const block = denied(input.session, PERMISSIONS.SHIFTS_CLOSE);
    if (block) return block;
    if (!input.outletId) return { ok: false, status: 400, body: { error: "Outlet is required" } };
    const shift = await findOpenPosShiftForOutlet(input.outletId);
    if (!shift) return { ok: false, status: 404, body: { error: "Open shift not found" } };
    const amountAzn = num(input.payload.amountAzn, 0);
    if (!(amountAzn > 0)) return { ok: false, status: 400, body: { error: "Amount must be positive" } };
    await createPosCashDrop({
      organizationId: input.organizationId,
      shiftId: shift.id,
      amountAzn,
      note: str(input.payload.note) || null,
      kind: kind === "shift.cashIn" ? "IN" : "DROP",
    });
    return { ok: true, status: 200, body: { drawer: await cashDrawerForShift(shift) } };
  }

  if (kind === "shift.close") {
    const block = denied(input.session, PERMISSIONS.SHIFTS_CLOSE);
    if (block) return block;
    if (!input.outletId) return { ok: false, status: 400, body: { error: "Outlet is required" } };
    const shift = await findOpenPosShiftForOutlet(input.outletId);
    if (!shift) return { ok: false, status: 404, body: { error: "Open shift not found" } };
    const blockers = await countShiftCloseBlockers(shift.outletId);
    if (blockers.blocked > 0) {
      return {
        ok: false,
        status: 409,
        body: {
          error: "Cannot Z-close with open tickets",
          code: blockers.pendingHub > 0 ? "PENDING_HUB" : "OPEN_TICKETS",
          openTickets: blockers.openTickets,
          pendingHub: blockers.pendingHub,
        },
      };
    }
    const countedCash = num(input.payload.countedCash, Number.NaN);
    if (!Number.isFinite(countedCash) || countedCash < 0) {
      return { ok: false, status: 400, body: { error: "Counted cash is required" } };
    }
    const closedAt = new Date();
    const drawer = await cashDrawerForShift({ ...shift, closedAt, countedCash });
    await assertFbRevenueChannel(SATELLITE_FB_SHIFT_CLOSED);
    const fiscalZ = await requestFiscalZ({
      organizationId: input.organizationId,
      outletCode: shift.outlet.code,
      fiscalDeviceId: shift.fiscalDeviceId,
    });
    const closed = await finalizePosShiftClose(shift.id, {
      closedAt,
      countedCash,
      expectedCash: drawer.expected,
      cashVariance: drawer.variance,
    });
    await reportPosShiftStatus({
      outletCode: shift.outlet.code,
      status: "CLOSED",
      shiftId: shift.id,
      closedAt: closed.closedAt?.toISOString(),
    });
    void dispatchFbShiftClosed({
      shiftId: closed.id,
      outletId: closed.outletId,
      outletCode: closed.outlet.code,
      openedAt: closed.openedAt,
      closedAt: closed.closedAt ?? closedAt,
    }).catch(() => undefined);
    await recordFbAudit({ userId: input.session?.sub }, "PosShift", closed.id, "CLOSE", {
      countedCash,
      expectedCash: drawer.expected,
      cashVariance: drawer.variance,
      fiscalZ: fiscalZ.status,
    });
    const xReport = await buildShiftXReport(input.organizationId, closed.id);
    return { ok: true, status: 200, body: { shiftId: closed.id, drawer, fiscalZ, xReport } };
  }

  if (kind === "shift.cardSettlement") {
    const block = denied(input.session, PERMISSIONS.SHIFTS_CLOSE);
    if (block) return block;
    const shiftId = str(input.payload.shiftId);
    const shift = await prisma.posShift.findFirst({ where: { id: shiftId, organizationId: input.organizationId } });
    if (!shift) return { ok: false, status: 404, body: { error: "Shift not found" } };
    const row = await createCardSettlement({
      organizationId: input.organizationId,
      shiftId,
      terminalLabel: str(input.payload.terminalLabel) || null,
      ourTotalAzn: num(input.payload.ourTotalAzn, 0),
      terminalTotalAzn: num(input.payload.terminalTotalAzn, 0),
      count: Math.max(0, Math.trunc(num(input.payload.count, 0))),
      enteredBy: sessionActorName(input.session),
    });
    return {
      ok: true,
      status: 200,
      body: {
        settlement: {
          id: row.id,
          varianceAzn: Number(row.varianceAzn),
          ourTotalAzn: Number(row.ourTotalAzn),
          terminalTotalAzn: Number(row.terminalTotalAzn),
        },
      },
    };
  }

  if (kind === "shift.dayClose") {
    const block = denied(input.session, PERMISSIONS.SHIFTS_CLOSE);
    if (block) return block;
    const shiftId = str(input.payload.shiftId);
    const shift = await prisma.posShift.findFirst({ where: { id: shiftId, organizationId: input.organizationId } });
    if (!shift) return { ok: false, status: 404, body: { error: "Shift not found" } };
    if (input.outletId) {
      const blockers = await countShiftCloseBlockers(input.outletId);
      if (blockers.blocked > 0) {
        return {
          ok: false,
          status: 409,
          body: { error: "Cannot close the day with open tickets", code: "OPEN_TICKETS", ...blockers },
        };
      }
    }
    const cashierName = sessionActorName(input.session) ?? "Cashier";
    await upsertDayCloseDraft({
      organizationId: input.organizationId,
      shiftId,
      cashierName,
      shiftOpenWitness: str(input.payload.shiftOpenWitness) || null,
      countWitness: str(input.payload.countWitness) || null,
      chiefCashierName: str(input.payload.chiefCashierName) || null,
      accountantName: str(input.payload.accountantName) || null,
    });
    const packed = await desktopDayClose(input.organizationId, shiftId, cashierName);
    return { ok: true, status: 200, body: packed ?? {} };
  }

  return { ok: false, status: 400, body: { error: "Unknown shift op", kind } };
}
