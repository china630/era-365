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
import { reportPosShiftStatusBestEffort } from "@/lib/pms-bridge-client";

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

type OpenShiftRowInput = {
  organizationId: string;
  outletId: string;
  openingCash: number;
  openedBy: string | null;
  fiscalDeviceId: string | null;
  bankTerminalId: string | null;
  automatic?: boolean;
};

function isUniqueOpenShiftViolation(err: unknown): boolean {
  return (
    err instanceof Prisma.PrismaClientKnownRequestError &&
    err.code === "P2002"
  );
}

type Tx = Prisma.TransactionClient;

export async function withOutletShiftTransaction<T>(
  outletId: string,
  fn: (tx: Tx) => Promise<T>,
): Promise<T> {
  return prisma.$transaction(async (rawTx) => {
    const tx = rawTx as Tx;
    await tx.$executeRaw(Prisma.sql`SELECT pg_advisory_xact_lock(hashtext(${outletId}))`);
    return fn(tx);
  });
}

/** One OPEN row per outlet; returns existing OPEN when concurrent or P2002. */
export async function insertOpenPosShiftOrGetExisting(tx: Tx, input: OpenShiftRowInput) {
  const existing = await tx.posShift.findFirst({
    where: { outletId: input.outletId, status: "OPEN" },
    orderBy: { openedAt: "desc" },
    include: { outlet: true },
  });
  if (existing) return { shift: existing, created: false as const };

  try {
    const shift = await tx.posShift.create({
      data: {
        organizationId: input.organizationId,
        outletId: input.outletId,
        openingCash: input.openingCash,
        openedBy: input.openedBy,
        fiscalDeviceId: input.fiscalDeviceId,
        bankTerminalId: input.bankTerminalId,
        status: "OPEN",
      },
      include: { outlet: true },
    });
    return { shift, created: true as const };
  } catch (err) {
    if (!isUniqueOpenShiftViolation(err)) throw err;
    const raced = await tx.posShift.findFirst({
      where: { outletId: input.outletId, status: "OPEN" },
      orderBy: { openedAt: "desc" },
      include: { outlet: true },
    });
    if (raced) return { shift: raced, created: false as const };
    throw err;
  }
}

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

/** Opens one OPEN shift per outlet (hotel-style ensure). Advisory lock + partial unique on OPEN. */
export async function ensureOpenPosShiftForOutlet(
  outletId: string,
  opts: EnsureOpenOpts = {},
) {
  const openedBy = await resolveOpenedBy(opts.openedBy);
  const { shift, created } = await withOutletShiftTransaction(outletId, async (tx) => {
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
    return insertOpenPosShiftOrGetExisting(tx, {
      organizationId: outlet.organizationId,
      outletId: outlet.id,
      openingCash: 0,
      openedBy,
      fiscalDeviceId: devices.fiscalDeviceId,
      bankTerminalId: devices.bankTerminalId,
      automatic: true,
    });
  });

  if (created) {
    await recordFbAudit(
      { userId: openedBy ?? undefined },
      "PosShift",
      shift.id,
      "OPEN",
      {
        outletId: shift.outletId,
        outletCode: shift.outlet.code,
        openingCash: 0,
        automatic: true,
        fiscalDeviceId: shift.fiscalDeviceId,
        bankTerminalId: shift.bankTerminalId,
      },
    );
    void reportPosShiftStatusBestEffort(
      {
        outletCode: shift.outlet.code,
        status: "OPEN",
        shiftId: shift.id,
      },
      shift.organizationId,
    );
  }

  return shift;
}

/** Manual open with non-zero float; same lock/unique semantics as auto-open. */
export async function manualOpenPosShiftForOutlet(input: {
  outletId: string;
  organizationId: string;
  outletCode: string;
  openingCash: number;
  openedBy: string | null;
  fiscalDeviceId: string | null;
  bankTerminalId: string | null;
}) {
  return withOutletShiftTransaction(input.outletId, async (tx) =>
    insertOpenPosShiftOrGetExisting(tx, {
      organizationId: input.organizationId,
      outletId: input.outletId,
      openingCash: input.openingCash,
      openedBy: input.openedBy,
      fiscalDeviceId: input.fiscalDeviceId,
      bankTerminalId: input.bankTerminalId,
      automatic: false,
    }),
  );
}

async function autoShiftZeroFloatEligible(
  tx: Tx,
  shift: { id: string; openingCash: Prisma.Decimal | number },
): Promise<boolean> {
  if (Number(shift.openingCash) > 0) return false;
  const openAudit = await tx.satelliteAuditLog.findFirst({
    where: {
      entityType: "PosShift",
      entityId: shift.id,
      action: "OPEN",
    },
    orderBy: { createdAt: "asc" },
  });
  if (!openAudit?.changesJson) return false;
  try {
    const meta = JSON.parse(openAudit.changesJson) as { automatic?: boolean };
    return meta.automatic === true;
  } catch {
    return false;
  }
}

/** Whether UI may POST opening cash on an already-open auto shift (13.1.7 carry-over). */
export async function shiftCanRaiseAutoOpeningCash(
  shiftId: string,
  outletId: string,
): Promise<boolean> {
  return withOutletShiftTransaction(outletId, async (tx) => {
    const shift = await tx.posShift.findFirst({
      where: { id: shiftId, outletId, status: "OPEN" },
    });
    if (!shift) return false;
    return autoShiftZeroFloatEligible(tx, shift);
  });
}

/** Raise opening float on an existing auto-opened shift (openingCash 0, audit OPEN automatic). */
export async function applyOpeningCashToAutoShift(input: {
  shiftId: string;
  outletId: string;
  organizationId: string;
  openingCash: number;
  actorId: string | null;
}) {
  if (!(input.openingCash > 0)) return { updated: false as const, shift: null };

  return withOutletShiftTransaction(input.outletId, async (tx) => {
    const shift = await tx.posShift.findFirst({
      where: { id: input.shiftId, outletId: input.outletId, status: "OPEN" },
      include: { outlet: true },
    });
    if (!shift) return { updated: false as const, shift: null };
    if (!(await autoShiftZeroFloatEligible(tx, shift))) {
      return { updated: false as const, shift };
    }

    const updated = await tx.posShift.update({
      where: { id: shift.id },
      data: { openingCash: input.openingCash },
      include: { outlet: true },
    });
    return { updated: true as const, shift: updated };
  }).then(async (result) => {
    if (result.updated && result.shift) {
      await recordFbAudit(
        { userId: input.actorId ?? undefined },
        "PosShift",
        result.shift.id,
        "OPENING_CASH_SET",
        {
          openingCash: input.openingCash,
          previousOpeningCash: 0,
          automaticShift: true,
        },
      );
    }
    return result;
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