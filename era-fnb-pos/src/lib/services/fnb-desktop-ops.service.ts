/** Apply one desktop outbox mutation. Ticket ids from the terminal live in Ticket.externalRef. */
import { prisma } from "@/lib/prisma";
import { PERMISSIONS, type Permission } from "@/lib/auth/permissions";
import { sessionHasFnbPermission } from "@/lib/auth/permission-check";
import type { SatelliteSessionPayload } from "@era/satellite-kit";
import {
  addTicketLines,
  createTicketWithLines,
  moveTicketToTable,
  occupyTableForTicket,
  setTicketDiscountPercent,
  voidTicketLineWithReason,
} from "@/lib/ticket.service";
import { mergeTicketsIntoTarget } from "@/lib/services/ticket-merge.service";
import {
  assertNoBlockingManagerRequests,
  ManagerRequestGuardError,
} from "@/lib/services/manager-request-guards.service";
import { recalculateTicketTotals } from "@/lib/ticket-helpers";
import { recordFbAudit } from "@/lib/satellite-audit";
import { applyDesktopPayOp } from "@/lib/services/fnb-desktop-pay.service";
import { applyDesktopShiftOp } from "@/lib/services/fnb-desktop-shift.service";
import { resolveDesktopCatalogScope } from "@/lib/desktop-catalog-outlet";
import {
  executeKitchenFire,
  desktopUsesServerKitchenFire,
} from "@/lib/kitchen-fire.service";
import { updateTicketLineKitchenStatus } from "@/lib/kds-line-update.service";
import { resolveSessionStaffRosterId } from "@/lib/staff-roster-session";
import { enqueueKitchenMoveChit } from "@/lib/kitchen-aux-print.service";
import {
  applyRelayPrintAck,
  type RelayPrintAckOutcome,
  PRINT_ERROR_OUTCOME_UNKNOWN,
  PRINT_ERROR_PRINTER_UNREACHABLE,
} from "@/lib/print-job-relay.service";

export type DesktopOpResult =
  | { ok: true; status: number; body: Record<string, unknown> }
  | { ok: false; status: number; body: Record<string, unknown> };

type Staff = SatelliteSessionPayload | null;

function denied(session: Staff, permission: Permission): DesktopOpResult | null {
  if (!session) return { ok: false, status: 401, body: { error: "Staff session required", code: "STAFF_REQUIRED" } };
  if (!sessionHasFnbPermission({
    login: session.login ?? "",
    email: session.email,
    role: session.role ?? "",
    permissions: session.permissions,
    isOwner: session.isOwner,
    pin: session.pin,
  }, permission)) {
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

async function findTicket(organizationId: string, clientOrServerId: string) {
  if (!clientOrServerId) return null;
  return prisma.ticket.findFirst({
    where: {
      organizationId,
      OR: [{ id: clientOrServerId }, { externalRef: clientOrServerId }],
    },
  });
}

async function findLine(ticketId: string, lineId: string) {
  return prisma.ticketLine.findFirst({
    where: {
      ticketId,
      OR: [{ id: lineId }, { clientOpId: lineId }],
    },
  });
}

export async function applyDesktopOp(input: {
  organizationId: string;
  outletId: string | null;
  deviceId: string;
  session: Staff;
  kind: string;
  payload: Record<string, unknown>;
  clientOpId: string;
}): Promise<DesktopOpResult> {
  const kind = input.kind || "ping";
  if (kind === "ping") return { ok: true, status: 200, body: { ok: true, kind } };

  if (kind === "ticket.open") {
    const block = denied(input.session, PERMISSIONS.TICKETS_OPEN);
    if (block) return block;
    if (!input.outletId) return { ok: false, status: 400, body: { error: "Outlet is required" } };
    const clientTicketId = str(input.payload.clientTicketId);
    if (!clientTicketId) return { ok: false, status: 400, body: { error: "clientTicketId is required" } };
    const existing = await findTicket(input.organizationId, clientTicketId);
    if (existing) return { ok: true, status: 200, body: { ticketId: existing.id, clientTicketId } };
    const tableId = str(input.payload.tableId) || null;
    if (tableId) {
      const table = await prisma.posTable.findFirst({ where: { id: tableId, outletId: input.outletId, organizationId: input.organizationId } });
      if (!table) return { ok: false, status: 404, body: { error: "Table not found" } };
      if (table.currentTicketId) {
        const open = await prisma.ticket.findFirst({ where: { id: table.currentTicketId, status: { in: ["OPEN", "HELD"] } } });
        if (open && open.externalRef !== clientTicketId) {
          return {
            ok: false,
            status: 409,
            body: {
              error: "Table already has an open check",
              code: "TABLE_CONFLICT",
              tableId,
              remoteTicketId: open.id,
              remoteExternalRef: open.externalRef,
              remoteDeviceId: open.deviceId,
            },
          };
        }
      }
    }
    const waiterStaffRosterId = await resolveSessionStaffRosterId(input.organizationId, input.session);
    const ticket = await createTicketWithLines({
      organizationId: input.organizationId,
      outletId: input.outletId,
      tableId: tableId ?? undefined,
      covers: Math.max(1, Math.trunc(num(input.payload.covers, 1))),
      guestName: str(input.payload.guestName) || undefined,
      waiterLabel: str(input.payload.waiterLabel) || undefined,
      waiterStaffRosterId,
      openedByName: str(input.payload.waiterLabel) || undefined,
      serviceChannel: tableId ? "DINE_IN" : "WALK_IN",
      walkInLabel: tableId ? undefined : str(input.payload.walkInLabel) || "Quick",
      lines: [],
      subtotalAzn: 0,
    });
    await prisma.ticket.update({
      where: { id: ticket.id },
      data: { externalRef: clientTicketId, deviceId: input.deviceId },
    });
    if (tableId) await occupyTableForTicket(tableId, ticket.id);
    return { ok: true, status: 200, body: { ticketId: ticket.id, clientTicketId } };
  }

  if (kind === "ticket.addLine") {
    const block = denied(input.session, PERMISSIONS.TICKETS_LINES);
    if (block) return block;
    const ticket = await findTicket(input.organizationId, str(input.payload.clientTicketId) || str(input.payload.ticketId));
    if (!ticket || !["OPEN", "HELD"].includes(ticket.status)) return { ok: false, status: 400, body: { error: "Open ticket required" } };
    const clientLineId = str(input.payload.clientLineId);
    if (clientLineId) {
      const already = await prisma.ticketLine.findFirst({ where: { ticketId: ticket.id, clientOpId: clientLineId } });
      if (already) return { ok: true, status: 200, body: { lineId: already.id } };
    }
    if (input.outletId && ticket.outletId !== input.outletId) {
      return {
        ok: false,
        status: 403,
        body: { error: "Device outlet does not match ticket outlet", code: "OUTLET_MISMATCH" },
      };
    }
    const modifiers = Array.isArray(input.payload.modifiers) ? input.payload.modifiers : [];
    await addTicketLines(ticket.id, input.organizationId, [
      {
        description: str(input.payload.description) || "Item",
        qty: Math.max(1, Math.trunc(num(input.payload.qty, 1))),
        unitPriceAzn: num(input.payload.unitPriceAzn),
        menuItemPlu: str(input.payload.menuItemPlu) || undefined,
        notes: str(input.payload.notes) || undefined,
        seatNo: input.payload.seatNo == null ? undefined : Math.trunc(num(input.payload.seatNo)),
        courseNumber: input.payload.courseNumber == null ? undefined : Math.trunc(num(input.payload.courseNumber)),
        modifiers: modifiers.map((raw) => {
          const row = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
          return {
            modifierId: str(row.modifierId) || undefined,
            name: str(row.name) || "Modifier",
            priceDeltaAzn: num(row.priceDeltaAzn),
            qty: Math.max(1, Math.trunc(num(row.qty, 1))),
          };
        }),
      },
    ]);
    const created = await prisma.ticketLine.findFirst({ where: { ticketId: ticket.id }, orderBy: { id: "desc" } });
    if (created && clientLineId) {
      await prisma.ticketLine.update({ where: { id: created.id }, data: { clientOpId: clientLineId } });
    }
    const updated = await recalculateTicketTotals(ticket.id);
    return { ok: true, status: 200, body: { lineId: created?.id ?? "", totalAzn: Number(updated.totalAzn) } };
  }

  if (kind === "ticket.fire" || kind === "ticket.fireCourse") {
    const block = denied(input.session, PERMISSIONS.TICKETS_FIRE);
    if (block) return block;
    const ticket = await findTicket(input.organizationId, str(input.payload.clientTicketId) || str(input.payload.ticketId));
    if (!ticket || !["OPEN", "HELD"].includes(ticket.status)) return { ok: false, status: 400, body: { error: "Open ticket required" } };
    const course = kind === "ticket.fireCourse" ? Math.trunc(num(input.payload.courseNumber, 1)) : 0;
    const device = await prisma.fnbDesktopDevice.findFirst({
      where: { id: input.deviceId, organizationId: input.organizationId },
      select: { appVersion: true },
    });
    const serverOwned = desktopUsesServerKitchenFire(device?.appVersion);
    const fire = await executeKitchenFire({
      organizationId: input.organizationId,
      ticketId: ticket.id,
      courseNumber: course > 0 ? course : undefined,
      desktopFireAll: kind === "ticket.fire",
      idempotencyKey: input.clientOpId,
      deviceId: input.deviceId,
      source: "desktop",
      serverOwnedKitchenPrint: serverOwned,
    });
    if (fire.blocked) {
      return { ok: false, status: 400, body: { error: fire.code, printWarnings: fire.printWarnings } };
    }
    return { ok: true, status: 200, body: { firedCount: fire.firedCount, printWarnings: fire.printWarnings } };
  }

  if (kind === "ticket.voidLine") {
    const reason = str(input.payload.reason);
    const ticket = await findTicket(input.organizationId, str(input.payload.clientTicketId) || str(input.payload.ticketId));
    if (!ticket) return { ok: false, status: 404, body: { error: "Ticket not found" } };
    const line = await findLine(ticket.id, str(input.payload.clientLineId) || str(input.payload.lineId));
    if (!line) return { ok: false, status: 404, body: { error: "Line not found" } };
    try {
      await assertNoBlockingManagerRequests({
        organizationId: input.organizationId,
        ticketId: ticket.id,
        lineIds: [line.id],
      });
    } catch (err) {
      if (err instanceof ManagerRequestGuardError) {
        return { ok: false, status: err.httpStatus, body: { code: err.code } };
      }
      throw err;
    }
    const block = denied(input.session, line.kitchenStatus === "NEW" ? PERMISSIONS.TICKETS_LINES : PERMISSIONS.TICKETS_VOID);
    if (block) return block;
    if (line.kitchenStatus !== "NEW" && line.kitchenStatus !== "VOID" && !reason) {
      return { ok: false, status: 400, body: { error: "Reason is required" } };
    }
    if (line.kitchenStatus !== "VOID") await voidTicketLineWithReason(line.id, reason || "removed");
    await recalculateTicketTotals(ticket.id);
    await recordFbAudit({ userId: input.session?.sub }, "TicketLine", line.id, "VOID", { ticketId: ticket.id, reason, source: "desktop" });
    return { ok: true, status: 200, body: { lineId: line.id } };
  }

  if (kind === "ticket.discount") {
    const block = denied(input.session, PERMISSIONS.TICKETS_DISCOUNT);
    if (block) return block;
    const ticket = await findTicket(input.organizationId, str(input.payload.clientTicketId) || str(input.payload.ticketId));
    if (!ticket || !["OPEN", "HELD"].includes(ticket.status)) return { ok: false, status: 400, body: { error: "Open ticket required" } };
    try {
      await assertNoBlockingManagerRequests({ organizationId: input.organizationId, ticketId: ticket.id });
    } catch (err) {
      if (err instanceof ManagerRequestGuardError) {
        return { ok: false, status: err.httpStatus, body: { code: err.code } };
      }
      throw err;
    }
    const discountPercent = num(input.payload.discountPercent);
    await setTicketDiscountPercent(ticket.id, discountPercent);
    const updated = await recalculateTicketTotals(ticket.id);
    await recordFbAudit({ userId: input.session?.sub }, "Ticket", ticket.id, "DISCOUNT", { discountPercent, source: "desktop" });
    return { ok: true, status: 200, body: { totalAzn: Number(updated.totalAzn) } };
  }

  if (kind === "ticket.move") {
    const block = denied(input.session, PERMISSIONS.TICKETS_MOVE);
    if (block) return block;
    const ticket = await findTicket(input.organizationId, str(input.payload.clientTicketId) || str(input.payload.ticketId));
    if (!ticket || !["OPEN", "HELD"].includes(ticket.status)) return { ok: false, status: 400, body: { error: "Open ticket required" } };
    try {
      await assertNoBlockingManagerRequests({ organizationId: input.organizationId, ticketId: ticket.id });
    } catch (err) {
      if (err instanceof ManagerRequestGuardError) {
        return { ok: false, status: err.httpStatus, body: { code: err.code } };
      }
      throw err;
    }
    const tableId = str(input.payload.tableId);
    const table = await prisma.posTable.findFirst({ where: { id: tableId, outletId: ticket.outletId } });
    if (!table) return { ok: false, status: 404, body: { error: "Table not found" } };
    if (table.currentTicketId && table.currentTicketId !== ticket.id) {
      return { ok: false, status: 409, body: { error: "Table already has an open check", code: "TABLE_CONFLICT", tableId } };
    }
    await moveTicketToTable(ticket.id, table.id);
    const movedLines = await prisma.ticketLine.findMany({
      where: {
        ticketId: ticket.id,
        organizationId: input.organizationId,
        kitchenStatus: { notIn: ["NEW", "VOID"] },
      },
      select: { id: true },
    });
    await enqueueKitchenMoveChit({
      organizationId: input.organizationId,
      ticketId: ticket.id,
      lineIds: movedLines.map((l) => l.id),
    });
    await recordFbAudit({ userId: input.session?.sub }, "Ticket", ticket.id, "MOVE_TABLE", { toTableId: table.id, source: "desktop" });
    return { ok: true, status: 200, body: { ticketId: ticket.id, tableId: table.id } };
  }

  if (kind === "ticket.merge") {
    const block = denied(input.session, PERMISSIONS.TICKETS_MOVE);
    if (block) return block;
    const target = await findTicket(input.organizationId, str(input.payload.clientTicketId) || str(input.payload.ticketId));
    const source = await findTicket(input.organizationId, str(input.payload.sourceClientTicketId) || str(input.payload.sourceTicketId));
    if (!target || !source) return { ok: false, status: 404, body: { error: "Ticket not found" } };
    try {
      await assertNoBlockingManagerRequests({ organizationId: input.organizationId, ticketId: target.id });
      await assertNoBlockingManagerRequests({ organizationId: input.organizationId, ticketId: source.id });
    } catch (err) {
      if (err instanceof ManagerRequestGuardError) {
        return { ok: false, status: err.httpStatus, body: { code: err.code } };
      }
      throw err;
    }
    const result = await mergeTicketsIntoTarget(input.organizationId, target.id, source.id);
    await recordFbAudit({ userId: input.session?.sub }, "Ticket", target.id, "MERGE", { sourceTicketId: source.id, source: "desktop" });
    return { ok: true, status: 200, body: result as unknown as Record<string, unknown> };
  }

  if (kind === "ticket.precheck") {
    const block = denied(input.session, PERMISSIONS.TICKETS_OPEN);
    if (block) return block;
    const ticket = await findTicket(input.organizationId, str(input.payload.clientTicketId) || str(input.payload.ticketId));
    if (!ticket) return { ok: false, status: 404, body: { error: "Ticket not found" } };
    return { ok: true, status: 200, body: { ticketId: ticket.id, precheck: true } };
  }

  if (kind === "print.job") {
    const clientPrintJobId = str(input.payload.clientPrintJobId) || input.clientOpId;
    const existing = await prisma.printJob.findFirst({
      where: {
        organizationId: input.organizationId,
        OR: [{ clientPrintJobId }, { clientOpId: clientPrintJobId }],
      },
    });
    if (existing) return { ok: true, status: 200, body: { printJobId: existing.id, replayed: true } };
    const ticket = await findTicket(input.organizationId, str(input.payload.clientTicketId) || str(input.payload.ticketId));
    const created = await prisma.printJob.create({
      data: {
        organizationId: input.organizationId,
        ticketId: ticket?.id ?? null,
        type: str(input.payload.type) || "PRECHECK",
        payload: input.payload as object,
        status: "QUEUED",
        clientOpId: clientPrintJobId,
        clientPrintJobId,
        fnbPrinterId: str(input.payload.printerId) || null,
        relayDeviceId: str(input.payload.relayDeviceId) || null,
        relayStatus: str(input.payload.relayStatus) || null,
      },
    });
    return { ok: true, status: 200, body: { printJobId: created.id, replayed: false } };
  }

  if (kind === "print.relay") {
    const device = await prisma.fnbDesktopDevice.findFirst({ where: { id: input.deviceId } });
    if (desktopUsesServerKitchenFire(device?.appVersion)) {
      const docType = str(input.payload.type) || "KITCHEN_TICKET";
      if (docType === "KITCHEN_TICKET" || docType === "BAR_TICKET") {
        return {
          ok: false,
          status: 409,
          body: { error: "Server-owned kitchen print", code: "SERVER_KITCHEN_PRINT" },
        };
      }
    }
    const clientPrintJobId = str(input.payload.clientPrintJobId) || input.clientOpId;
    const existing = await prisma.printJob.findFirst({
      where: { organizationId: input.organizationId, clientPrintJobId },
    });
    if (existing) {
      const terminal =
        existing.status === "PRINTED" ||
        existing.relayStatus === "DELIVERED" ||
        existing.status === "PRINTING";
      if (!terminal) {
        await prisma.printJob.updateMany({
          where: {
            id: existing.id,
            organizationId: input.organizationId,
            status: "QUEUED",
            relayStatus: "PENDING",
          },
          data: {
            relayDeviceId: str(input.payload.relayDeviceId) || existing.relayDeviceId,
          },
        });
      }
      return { ok: true, status: 200, body: { printJobId: existing.id, replayed: true } };
    }
    const created = await prisma.printJob.create({
      data: {
        organizationId: input.organizationId,
        type: str(input.payload.type) || "KITCHEN_TICKET",
        payload: input.payload as object,
        status: "QUEUED",
        clientOpId: clientPrintJobId,
        clientPrintJobId,
        fnbPrinterId: str(input.payload.printerId) || null,
        relayDeviceId: str(input.payload.relayDeviceId) || null,
        relayStatus: "PENDING",
      },
    });
    return { ok: true, status: 200, body: { printJobId: created.id, replayed: false } };
  }

  if (kind === "print.relayAck") {
    const clientPrintJobId = str(input.payload.clientPrintJobId);
    const deliverySeq = Number(input.payload.deliverySeq);
    const outcomeRaw = str(input.payload.outcome);
    let outcome: RelayPrintAckOutcome = "printed";
    if (outcomeRaw === PRINT_ERROR_PRINTER_UNREACHABLE) outcome = PRINT_ERROR_PRINTER_UNREACHABLE;
    else if (outcomeRaw === PRINT_ERROR_OUTCOME_UNKNOWN) outcome = PRINT_ERROR_OUTCOME_UNKNOWN;
    const seq =
      Number.isFinite(deliverySeq) && deliverySeq > 0
        ? deliverySeq
        : (
            await prisma.printJob.findFirst({
              where: {
                organizationId: input.organizationId,
                OR: [{ clientPrintJobId }, { id: clientPrintJobId }],
              },
              select: { relayDeliverySeq: true },
            })
          )?.relayDeliverySeq ?? 0;
    const result = await applyRelayPrintAck({
      organizationId: input.organizationId,
      clientPrintJobId,
      deliverySeq: seq,
      outcome,
    });
    if (!result.ok) return { ok: false, status: result.status, body: { error: result.error } };
    return { ok: true, status: 200, body: { printJobId: result.printJobId } };
  }

  if (kind === "kds.bump") {
    const block = denied(input.session, PERMISSIONS.KDS_BUMP);
    if (block) return block;
    const lineId = str(input.payload.lineId);
    const status = str(input.payload.kitchenStatus);
    const line = await prisma.ticketLine.findFirst({ where: { id: lineId, organizationId: input.organizationId } });
    if (!line) return { ok: false, status: 404, body: { error: "Line not found" } };
    if (status === "SERVED") {
      await prisma.ticketLine.update({
        where: { id: line.id },
        data: { kitchenStatus: "DONE", servedAt: new Date() },
      });
      return { ok: true, status: 200, body: { lineId: line.id, kitchenStatus: "SERVED" } };
    }
    if (status !== "IN_PREP" && status !== "DONE") {
      return { ok: false, status: 400, body: { error: "kitchenStatus must be IN_PREP, DONE, or SERVED" } };
    }
    const updated = await updateTicketLineKitchenStatus(line.id, status);
    return { ok: true, status: 200, body: { lineId: updated.id, kitchenStatus: updated.kitchenStatus } };
  }

  const shift = await applyDesktopShiftOp(input);
  if (shift) return shift;

  const paid = await applyDesktopPayOp(input);
  if (paid) return paid;

  return { ok: false, status: 400, body: { error: "Unknown op", kind } };
}

export async function catalogForDevice(organizationId: string, outletId: string | null) {
  const scope = await resolveDesktopCatalogScope(organizationId, outletId);
  const outletFilter = scope.kind === "outlet" ? { outletId: scope.outletId } : {};
  const versionTag =
    scope.kind === "outlet" ? `o${scope.outletId}` : "org";
  const [categories, halls, tables] = await Promise.all([
    prisma.menuCategory.findMany({
      where: { organizationId, ...outletFilter },
      include: {
        items: {
          where: { active: true },
          select: {
            id: true,
            name: true,
            plu: true,
            priceAzn: true,
            station: true,
            categoryId: true,
            portions: { where: { active: true }, select: { id: true, name: true, priceAzn: true, sortOrder: true } },
            modifierGroups: {
              include: {
                group: {
                  include: { modifiers: { where: { active: true }, orderBy: { sortOrder: "asc" } } },
                },
              },
            },
          },
        },
      },
      orderBy: { sortOrder: "asc" },
    }),
    prisma.posHall.findMany({ where: { organizationId, ...outletFilter }, orderBy: { sortOrder: "asc" } }),
    prisma.posTable.findMany({ where: { organizationId, ...outletFilter }, orderBy: { code: "asc" } }),
  ]);
  return {
    version: `${versionTag}-c${categories.length}-h${halls.length}-t${tables.length}`,
    fetchedAt: new Date().toISOString(),
    categories: categories.map((category) => ({
      id: category.id,
      name: category.name,
      outletId: category.outletId,
      items: category.items.map((item) => ({
        id: item.id,
        name: item.name,
        plu: item.plu,
        priceAzn: Number(item.priceAzn),
        station: item.station,
        categoryId: item.categoryId,
        portions: item.portions.map((portion) => ({ id: portion.id, name: portion.name, priceAzn: Number(portion.priceAzn) })),
        modifierGroups: item.modifierGroups.map((link) => ({
          id: link.group.id,
          name: link.group.name,
          minSelect: link.group.minSelect,
          maxSelect: link.group.maxSelect,
          required: link.group.required,
          modifiers: link.group.modifiers.map((mod) => ({
            id: mod.id,
            name: mod.name,
            priceDeltaAzn: Number(mod.priceDeltaAzn),
          })),
        })),
      })),
    })),
    halls,
    tables,
  };
}

export async function floorForDevice(organizationId: string, outletId: string | null) {
  const outletFilter = outletId ? { outletId } : {};
  const [halls, tables, tickets] = await Promise.all([
    prisma.posHall.findMany({ where: { organizationId, ...outletFilter }, orderBy: { sortOrder: "asc" } }),
    prisma.posTable.findMany({ where: { organizationId, ...outletFilter }, orderBy: { code: "asc" } }),
    prisma.ticket.findMany({
      where: { organizationId, ...outletFilter, status: { in: ["OPEN", "HELD"] } },
      include: { lines: { include: { modifiers: true } }, table: true },
      orderBy: { openedAt: "asc" },
    }),
  ]);
  return { halls, tables, tickets };
}
