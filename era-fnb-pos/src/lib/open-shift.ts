import { Prisma } from "@prisma/client";
import { resolveDefaultDevicesForSatellite, resolveOperatingMode } from "@era/satellite-kit";
import { prisma } from "@/lib/prisma";
import { isShiftStale } from "@/lib/business-day";
import { fiscalizeOnParent } from "@/lib/fiscal-route";
import { getFnbOrgProfile } from "@/lib/fnb-org-profile";
import { findOpenPosShiftForOutlet } from "@/lib/shift.service";
import { recordFbAudit } from "@/lib/satellite-audit";
import { getSatelliteSession, sessionActorName } from "@/lib/session";
import { requestOrganizationId } from "@/lib/request-organization";

export class ShiftRequiredError extends Error {
  readonly code = "SHIFT_REQUIRED";

  constructor() {
    super("Open a shift before selling");
    this.name = "ShiftRequiredError";
  }
}

export class ShiftStaleError extends Error {
  readonly code = "SHIFT_STALE";

  constructor() {
    super("Close the previous business day before opening new checks");
    this.name = "ShiftStaleError";
  }
}

type EnsureOpenOpts = {
  openedBy?: string | null;
};

async function resolveOpenedBy(explicit?: string | null): Promise<string | null> {
  if (explicit !== undefined) return explicit;
  try {
    const session = await getSatelliteSession();
    return sessionActorName(session);
  } catch {
    return null;
  }
}

async function resolveDefaultShiftDevices(outlet: { code: string }) {
  const organizationId = requestOrganizationId();
  const mode = await resolveOperatingMode(organizationId);
  const parentFiscalRoute = fiscalizeOnParent(mode);
  const defaults = resolveDefaultDevicesForSatellite({
    organizationId,
    outletCode: outlet.code,
  });
  const fiscalDeviceId = parentFiscalRoute ? null : (defaults.fiscalDeviceId ?? null);
  const bankTerminalId = defaults.bankTerminalId ?? null;
  return { fiscalDeviceId, bankTerminalId };
}

/** Opens one OPEN shift per outlet (hotel-style ensure). Uses advisory lock to avoid duplicate OPEN rows. */
export async function ensureOpenPosShiftForOutlet(
  outletId: string,
  opts: EnsureOpenOpts = {},
) {
  const openedBy = await resolveOpenedBy(opts.openedBy);
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw(Prisma.sql`SELECT pg_advisory_xact_lock(hashtext(${outletId}))`);
    const existing = await tx.posShift.findFirst({
      where: { outletId, status: "OPEN" },
      orderBy: { openedAt: "desc" },
    });
    if (existing) return existing;

    const outlet = await tx.outlet.findFirst({
      where: { id: outletId },
      select: { id: true, code: true, organizationId: true, capTill: true },
    });
    if (!outlet) throw new ShiftRequiredError();
    const { outletAllowsTill } = await import("@/lib/outlet-capabilities");
    if (!outletAllowsTill(outlet)) {
      const err = new Error("Outlet has no till capability — cannot open POS shift");
      (err as Error & { code?: string }).code = "OUTLET_NO_TILL";
      throw err;
    }

    const devices = await resolveDefaultShiftDevices(outlet);
    const shift = await tx.posShift.create({
      data: {
        organizationId: outlet.organizationId,
        outletId: outlet.id,
        openingCash: 0,
        openedBy,
        fiscalDeviceId: devices.fiscalDeviceId,
        bankTerminalId: devices.bankTerminalId,
        status: "OPEN",
      },
      include: { outlet: true },
    });

    await recordFbAudit(
      { userId: openedBy ?? undefined },
      "PosShift",
      shift.id,
      "OPEN",
      {
        outletId: outlet.id,
        outletCode: outlet.code,
        openingCash: 0,
        automatic: true,
        fiscalDeviceId: devices.fiscalDeviceId,
        bankTerminalId: devices.bankTerminalId,
      },
    );

    const { reportPosShiftStatus } = await import("@/lib/pms-bridge-client");
    await reportPosShiftStatus({
      outletCode: outlet.code,
      status: "OPEN",
      shiftId: shift.id,
    });

    return shift;
  });
}

export async function requireOpenShift(outletId: string, opts: EnsureOpenOpts = {}) {
  let shift = await findOpenPosShiftForOutlet(outletId);
  if (!shift) {
    shift = await ensureOpenPosShiftForOutlet(outletId, opts);
  }
  if (!shift) throw new ShiftRequiredError();
  return shift;
}

/** Shift whose drawer interval contains `at`. Pay uses requireOpenShift; other closes must not fail when the drawer is already shut. */
export async function shiftIdCovering(outletId: string, at: Date): Promise<string | null> {
  const shift = await prisma.posShift.findFirst({
    where: {
      outletId,
      openedAt: { lte: at },
      OR: [{ closedAt: null }, { closedAt: { gte: new Date(at.getTime() - 1000) } }],
    },
    orderBy: { openedAt: "desc" },
    select: { id: true },
  });
  return shift?.id ?? null;
}

/** Open shift for the current business day; auto-opens when none exists (ADR era-pos-auto-open-cash-shift). */
export async function requireCurrentShift(outletId: string, opts: EnsureOpenOpts = {}) {
  const shift = await requireOpenShift(outletId, opts);
  const profile = await getFnbOrgProfile();
  if (isShiftStale(shift.openedAt, new Date(), profile.businessDayStart)) {
    throw new ShiftStaleError();
  }
  return shift;
}