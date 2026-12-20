/** Desktop payment, room charge, hub defer, and closed-check actions. Reuses stage-1 services. */
import { prisma } from "@/lib/prisma";
import { PERMISSIONS, type Permission } from "@/lib/auth/permissions";
import { sessionHasFnbPermission } from "@/lib/auth/permission-check";
import type { SatelliteSessionPayload } from "@era/satellite-kit";
import {
  changeClosedCheckTender,
  closeTicket,
  createPayment,
  ManagerPinError,
  refundTicketPayment,
  retryTicketFiscal,
  TicketPaymentRouteError,
  transferPaidTicketToRoom,
  verifyManagerPin,
} from "@/lib/services/ticket-payments.service";
import { closeTicketRoomCharge, getTicketForDeferToHub, getTicketForRoomCharge, markTicketPendingHub } from "@/lib/ticket.service";
import { roomChargeBlockedReason, payBlockedReason, resolveTicketSettlement } from "@/lib/billing-router";
import { fetchGuestEntitlements, listInHouseGuests, postRoomCharge } from "@/lib/pms-bridge-client";
import { assertHotelFnbFeature } from "@/lib/fnb-module-gate";
import { resolveHotelRevenueCode } from "@era/satellite-kit/integration/hotel-revenue-route";
import { discountedLineAmounts } from "@/lib/ticket-line-amounts";
import { isUuid, releaseTableForTicket } from "@/lib/ticket-helpers";
import { shiftIdCovering } from "@/lib/open-shift";
import { postHotelSettlementPending } from "@/lib/settlement-hub-client";
import { recordFbAudit } from "@/lib/satellite-audit";
import { getAdminFiscalContext } from "@/lib/fiscal-context";
import { fnbDeskPaymentMethods } from "@/lib/org-payment-methods";
import { listPaymentMethodsForSatellite, paymentMethodsSynced } from "@era/satellite-kit";

type Staff = SatelliteSessionPayload | null;

export type DesktopPayResult =
  | { ok: true; status: number; body: Record<string, unknown> }
  | { ok: false; status: number; body: Record<string, unknown> };

function denied(session: Staff, permission: Permission): DesktopPayResult | null {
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

function num(v: unknown): number | undefined {
  return typeof v === "number" && Number.isFinite(v) ? v : undefined;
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

function routeFail(err: unknown): DesktopPayResult {
  if (err instanceof TicketPaymentRouteError) {
    return { ok: false, status: err.httpStatus, body: { error: err.message, code: err.code } };
  }
  if (err instanceof ManagerPinError) {
    return { ok: false, status: 401, body: { error: err.message, code: err.code } };
  }
  if (err && typeof err === "object" && "status" in err && "message" in err) {
    const e = err as { status?: number; message: string; code?: string };
    return { ok: false, status: typeof e.status === "number" ? e.status : 400, body: { error: e.message, code: e.code } };
  }
  throw err;
}

export async function desktopPaymentMethods(organizationId: string) {
  if (paymentMethodsSynced(organizationId)) {
    return listPaymentMethodsForSatellite({ organizationId, satelliteKey: "fnb" }).map((row) => ({
      code: row.code,
      label: row.nameAz || row.code,
      fiscalHint: row.fiscalHint,
    }));
  }
  return fnbDeskPaymentMethods().map((code) => ({
    code,
    label: code,
    fiscalHint: code === "CASH" ? "CASH" : code === "CARD" ? "CARD" : "NONE",
  }));
}

export async function desktopFiscalRoute(organizationId: string): Promise<string> {
  const ctx = await getAdminFiscalContext(organizationId);
  return ctx.fiscalRoute;
}

export async function desktopInHouse(query: string) {
  await assertHotelFnbFeature("in-house");
  return listInHouseGuests(query || undefined);
}

export async function desktopClosedChecks(organizationId: string, outletId: string | null) {
  const outletFilter = outletId ? { outletId } : {};
  const tickets = await prisma.ticket.findMany({
    where: { organizationId, ...outletFilter, status: { in: ["CLOSED", "PENDING_HUB"] } },
    include: { payments: true, table: true },
    orderBy: { openedAt: "desc" },
    take: 80,
  });
  return {
    tickets: tickets.map((ticket) => ({
      id: ticket.id,
      clientTicketId: ticket.externalRef,
      status: ticket.status,
      tableCode: ticket.table?.code ?? "",
      totalAzn: Number(ticket.totalAzn),
      fiscalRoute: ticket.fiscalRoute,
      fiscalStatus: ticket.fiscalStatus,
      fiscalReceiptId: ticket.fiscalReceiptId,
      hotelPending: ticket.status === "PENDING_HUB",
      payments: ticket.payments.map((row) => ({
        id: row.id,
        method: row.method,
        amountAzn: Number(row.amountAzn),
        status: row.status,
        rrn: row.rrn,
      })),
    })),
  };
}

export async function applyDesktopPayOp(input: {
  organizationId: string;
  outletId: string | null;
  session: Staff;
  kind: string;
  payload: Record<string, unknown>;
  clientOpId: string;
}): Promise<DesktopPayResult | null> {
  const kind = input.kind;
  if (kind === "ticket.payment") {
    const block = denied(input.session, PERMISSIONS.TICKETS_PAY);
    if (block) return block;
    const ticket = await findTicket(input.organizationId, str(input.payload.clientTicketId) || str(input.payload.ticketId));
    if (!ticket) return { ok: false, status: 404, body: { error: "Ticket not found" } };
    try {
      const payment = await createPayment(ticket.id, {
        method: str(input.payload.method) || "CASH",
        amount: num(input.payload.amount),
        cashTendered: num(input.payload.cashTendered),
        rrn: str(input.payload.rrn) || undefined,
        authCode: str(input.payload.authCode) || undefined,
        terminalLabel: str(input.payload.terminalLabel) || undefined,
        clientOpId: input.clientOpId,
        createdBy: input.session?.login ?? null,
      });
      await recordFbAudit({ userId: input.session?.sub }, "TicketPayment", payment.id, "CREATE", {
        ticketId: ticket.id,
        method: payment.method,
        amountAzn: Number(payment.amountAzn),
      });
      return { ok: true, status: 200, body: { paymentId: payment.id, ticketId: ticket.id } };
    } catch (err) {
      return routeFail(err);
    }
  }

  if (kind === "ticket.close") {
    const block = denied(input.session, PERMISSIONS.TICKETS_PAY);
    if (block) return block;
    const ticket = await findTicket(input.organizationId, str(input.payload.clientTicketId) || str(input.payload.ticketId));
    if (!ticket) return { ok: false, status: 404, body: { error: "Ticket not found" } };
    try {
      const result = await closeTicket(ticket.id, { print: false, closedByName: input.session?.login ?? null });
      await recordFbAudit({ userId: input.session?.sub }, "Ticket", ticket.id, "CLOSE", {
        fiscalStatus: result.fiscalStatus,
        fiscalRoute: result.fiscalRoute,
      });
      return { ok: true, status: 200, body: { ...result } };
    } catch (err) {
      return routeFail(err);
    }
  }

  if (kind === "ticket.roomCharge") {
    const block = denied(input.session, PERMISSIONS.ROOM_CHARGE);
    if (block) return block;
    try {
      await assertHotelFnbFeature("room-charge");
    } catch (err) {
      return routeFail(err);
    }
    const ticketRow = await findTicket(input.organizationId, str(input.payload.clientTicketId) || str(input.payload.ticketId));
    if (!ticketRow) return { ok: false, status: 404, body: { error: "Ticket not found" } };
    const reservationId = str(input.payload.reservationId);
    const roomNumber = str(input.payload.roomNumber);
    if (!reservationId && !roomNumber) {
      return { ok: false, status: 400, body: { error: "reservationId or roomNumber required" } };
    }
    const paper = input.payload.signatureOnPaper === true;
    const signaturePng = str(input.payload.signaturePng);
    if (!paper && !signaturePng) {
      return { ok: false, status: 400, body: { error: "Guest signature required", code: "SIGNATURE_REQUIRED" } };
    }
    await prisma.ticket.update({
      where: { id: ticketRow.id },
      data: {
        roomChargeReservationId: reservationId || roomNumber,
        roomNumberLabel: roomNumber || ticketRow.roomNumberLabel,
        guestName: str(input.payload.guestName) || ticketRow.guestName,
      },
    });
    const ticket = await getTicketForRoomCharge(ticketRow.id);
    if (!ticket) return { ok: false, status: 404, body: { error: "Ticket not found" } };
    const linked = ticket.roomChargeReservationId;
    const reservation = reservationId || (linked && isUuid(linked) ? linked : undefined);
    const room = roomNumber || (linked && !isUuid(linked) ? linked : undefined);
    const ticketForBilling = { ...ticket, roomChargeReservationId: ticket.roomChargeReservationId ?? reservation ?? room ?? null };
    const roomBlock = roomChargeBlockedReason(ticketForBilling);
    if (roomBlock) return { ok: false, status: 400, body: { error: roomBlock } };
    const settlement = await resolveTicketSettlement(ticketForBilling);
    if (settlement !== "HOTEL_FOLIO") {
      return { ok: false, status: 400, body: { error: "Room charge only for in-house hotel guests" } };
    }
    const amount = Number(ticket.totalAzn);
    if (amount <= 0) {
      const entitlements = await fetchGuestEntitlements({ reservationId: reservation, roomNumber: room });
      if (!entitlements?.found || !entitlements.breakfastIncluded) {
        return { ok: false, status: 403, body: { error: "Meal not included", denyReason: "MEAL_NOT_INCLUDED" } };
      }
    }
    if (ticket.lines.length === 0) return { ok: false, status: 400, body: { error: "Finance SKU is required" } };
    const amounts = discountedLineAmounts(
      ticket.lines.map((line) => ({ id: line.id, qty: Number(line.qty), unitPriceAzn: Number(line.unitPriceAzn) })),
      Number(ticket.totalAzn),
    );
    let result: { ok: boolean; status: number; body: unknown } | null = null;
    for (const line of ticket.lines) {
      const productSku = line.menuItem?.financeSku?.trim() ?? "";
      if (!productSku) return { ok: false, status: 400, body: { error: `Finance SKU is required for ${line.description}` } };
      let revenueCode = "";
      try {
        revenueCode = resolveHotelRevenueCode({
          category: line.menuItem?.category?.revenueCode,
          satellite: ticket.outlet.revenueCenterCode,
        });
      } catch {
        return { ok: false, status: 400, body: { error: `Revenue code is required for ${line.description}` } };
      }
      const { fnbTicketLineRef } = await import("@era/satellite-kit/integration/folio-charge-ref");
      const lineKey = fnbTicketLineRef(ticket.id, line.id);
      result = await postRoomCharge(
        {
          reservationId: reservation,
          roomNumber: room,
          revenueCode,
          amount: amounts.get(line.id) ?? 0,
          qty: line.qty,
          productSku,
          warehouseCode: ticket.outlet.financeWarehouseCode ?? undefined,
          description: `${line.qty}x ${line.description}`,
          outletCode: ticket.outlet.code,
          externalTicketId: lineKey,
        },
        lineKey,
      );
      if (!result.ok) break;
    }
    if (!result?.ok) {
      const failed = result?.body as { error?: string } | undefined;
      const denyReason =
        failed?.error === "CREDIT_LIMIT" || String(failed?.error ?? "").includes("CREDIT_LIMIT") ? "CREDIT_LIMIT" : failed?.error;
      return { ok: false, status: result?.status ?? 502, body: { ...(failed ?? {}), denyReason } };
    }
    const closedAt = new Date();
    await closeTicketRoomCharge(ticket.id, {
      closedAt,
      roomNumberLabel: room ?? ticket.roomNumberLabel,
      shiftId: await shiftIdCovering(ticket.outletId, closedAt),
      closedByName: input.session?.login ?? null,
    });
    await releaseTableForTicket(ticket.id, ticket.tableId);
    await recordFbAudit({ userId: input.session?.sub }, "Ticket", ticket.id, "ROOM_CHARGE", {
      reservationId: reservation,
      roomNumber: room,
      signatureOnPaper: paper,
      signatureAttached: Boolean(signaturePng),
    });
    return {
      ok: true,
      status: 200,
      body: {
        ticketId: ticket.id,
        fiscalStatus: "NOT_REQUIRED",
        signatureStored: false,
        signatureTodo: "TODO(verify): server stores signatureUrl, not a PNG attachment",
      },
    };
  }

  if (kind === "ticket.deferHub") {
    const block = denied(input.session, PERMISSIONS.DEFER_HUB);
    if (block) return block;
    try {
      await assertHotelFnbFeature("defer-to-hub");
    } catch (err) {
      return routeFail(err);
    }
    const found = await findTicket(input.organizationId, str(input.payload.clientTicketId) || str(input.payload.ticketId));
    if (!found) return { ok: false, status: 404, body: { error: "Ticket not found" } };
    const ticket = await getTicketForDeferToHub(found.id);
    if (!ticket) return { ok: false, status: 404, body: { error: "Ticket not found" } };
    if (!["OPEN", "HELD"].includes(ticket.status)) return { ok: false, status: 400, body: { error: "Ticket is not open" } };
    const settlement = await resolveTicketSettlement(ticket);
    if (settlement !== "HOTEL_HUB") {
      return { ok: false, status: 400, body: { error: payBlockedReason(settlement) ?? "Not eligible for reception defer" } };
    }
    const amount = Number(ticket.totalAzn);
    if (amount <= 0) return { ok: false, status: 400, body: { error: "Ticket total must be positive" } };
    const amounts = discountedLineAmounts(
      ticket.lines.map((line) => ({ id: line.id, qty: Number(line.qty), unitPriceAzn: Number(line.unitPriceAzn) })),
      amount,
    );
    const pendingIds: string[] = [];
    for (const line of ticket.lines) {
      if (!line.menuItem?.financeSku?.trim()) {
        return { ok: false, status: 400, body: { error: `Finance SKU is required for ${line.description}` } };
      }
      let revenueCode = "";
      try {
        revenueCode = resolveHotelRevenueCode({
          category: line.menuItem?.category?.revenueCode,
          satellite: ticket.outlet.revenueCenterCode,
        });
      } catch {
        return { ok: false, status: 400, body: { error: `Revenue code is required for ${line.description}` } };
      }
      const pending = await postHotelSettlementPending({
        sourceSystem: "FNB_POS",
        sourceRef: ticket.id,
        amount: amounts.get(line.id) ?? 0,
        description: `${line.qty}x ${line.description}`,
        payerLabel: ticket.walkInLabel?.trim() || ticket.guestName?.trim() || ticket.table?.code || "Walk-in",
        idempotencyKey: `ticket-${ticket.id}-${line.id}`,
        sku: line.menuItem?.financeSku?.trim(),
        qty: line.qty,
        revenueCode,
      });
      const pendingId = pending.id as string;
      if (pendingId) pendingIds.push(pendingId);
    }
    await markTicketPendingHub(ticket.id, JSON.stringify(pendingIds));
    await releaseTableForTicket(ticket.id, ticket.tableId);
    await recordFbAudit({ userId: input.session?.sub }, "Ticket", ticket.id, "DEFER_HUB", { amount, pendingCount: pendingIds.length });
    return { ok: true, status: 200, body: { ticketId: ticket.id, status: "PENDING_HUB", fiscalStatus: "DELEGATED_HOTEL" } };
  }

  if (kind === "ticket.changeTender") {
    const block = denied(input.session, PERMISSIONS.CLOSED_CHECK_TENDER_CHANGE);
    if (block) return block;
    const ticket = await findTicket(input.organizationId, str(input.payload.clientTicketId) || str(input.payload.ticketId));
    if (!ticket) return { ok: false, status: 404, body: { error: "Ticket not found" } };
    const payments = Array.isArray(input.payload.payments) ? (input.payload.payments as Record<string, unknown>[]) : [];
    try {
      const result = await changeClosedCheckTender(ticket.id, {
        managerPin: str(input.payload.managerPin),
        payments: payments.map((row) => ({
          method: str(row.method) || "CASH",
          amount: num(row.amount),
          rrn: str(row.rrn) || undefined,
        })),
      });
      await recordFbAudit({ userId: input.session?.sub }, "Ticket", ticket.id, "CHANGE_TENDER", {
        reason: str(input.payload.reason),
        payments: payments.length,
      });
      return { ok: true, status: 200, body: { ...result } };
    } catch (err) {
      return routeFail(err);
    }
  }

  if (kind === "ticket.refund") {
    const ticket = await findTicket(input.organizationId, str(input.payload.clientTicketId) || str(input.payload.ticketId));
    if (!ticket) return { ok: false, status: 404, body: { error: "Ticket not found" } };
    if (ticket.status === "PENDING_HUB") {
      return { ok: false, status: 409, body: { error: "Reception handles hotel pending refunds", code: "RECEPTION_ONLY" } };
    }
    const paymentId = str(input.payload.paymentId);
    const original = await prisma.ticketPayment.findFirst({ where: { id: paymentId, ticketId: ticket.id } });
    const method = (str(input.payload.refundMethod) || original?.method || "CASH").toUpperCase();
    const needsCard = method === "CARD";
    const allowed =
      input.session &&
      (needsCard
        ? sessionHasFnbPermission(
            {
              login: input.session.login ?? "",
              email: input.session.email,
              role: input.session.role ?? "",
              permissions: input.session.permissions,
              isOwner: input.session.isOwner,
              pin: input.session.pin,
            },
            PERMISSIONS.CARD_REFUND,
          )
        : sessionHasFnbPermission(
            {
              login: input.session.login ?? "",
              email: input.session.email,
              role: input.session.role ?? "",
              permissions: input.session.permissions,
              isOwner: input.session.isOwner,
              pin: input.session.pin,
            },
            PERMISSIONS.PAYMENT_OVERRIDE,
          ));
    if (!input.session) return { ok: false, status: 401, body: { error: "Staff session required", code: "STAFF_REQUIRED" } };
    if (!allowed) return { ok: false, status: 403, body: { error: "Forbidden", code: "FNB_NO_REFUND" } };
    try {
      const row = await refundTicketPayment(ticket.id, paymentId, {
        managerPin: str(input.payload.managerPin),
        amount: num(input.payload.amount),
        refundMethod: method,
        linkedPaymentId: paymentId,
      });
      await recordFbAudit({ userId: input.session.sub }, "TicketPayment", row.id, "REFUND", {
        ticketId: ticket.id,
        reason: str(input.payload.reason),
        refundMethod: method,
      });
      return { ok: true, status: 200, body: { paymentId: row.id } };
    } catch (err) {
      return routeFail(err);
    }
  }

  if (kind === "ticket.transferRoom") {
    const block = denied(input.session, PERMISSIONS.TRANSFER_PAID_TO_ROOM);
    if (block) return block;
    const ticket = await findTicket(input.organizationId, str(input.payload.clientTicketId) || str(input.payload.ticketId));
    if (!ticket) return { ok: false, status: 404, body: { error: "Ticket not found" } };
    try {
      const result = await transferPaidTicketToRoom(ticket.id, {
        managerPin: str(input.payload.managerPin),
        roomReservationId: str(input.payload.reservationId) || undefined,
        roomNumberLabel: str(input.payload.roomNumber) || undefined,
      });
      await recordFbAudit({ userId: input.session?.sub }, "Ticket", ticket.id, "TRANSFER_PAID_TO_ROOM", {
        reason: str(input.payload.reason),
        roomReservationId: str(input.payload.reservationId),
      });
      return { ok: true, status: 200, body: { ...result } };
    } catch (err) {
      return routeFail(err);
    }
  }

  if (kind === "ticket.fiscalRetry") {
    const block = denied(input.session, PERMISSIONS.PAYMENT_OVERRIDE);
    if (block) return block;
    const ticket = await findTicket(input.organizationId, str(input.payload.clientTicketId) || str(input.payload.ticketId));
    if (!ticket) return { ok: false, status: 404, body: { error: "Ticket not found" } };
    try {
      await verifyManagerPin(input.organizationId, str(input.payload.managerPin));
      const result = await retryTicketFiscal(ticket.id, str(input.payload.managerPin));
      await recordFbAudit({ userId: input.session?.sub }, "Ticket", ticket.id, "FISCAL_RETRY", {
        fiscalStatus: result.fiscalStatus,
      });
      return { ok: true, status: 200, body: { ...result } };
    } catch (err) {
      return routeFail(err);
    }
  }

  return null;
}
