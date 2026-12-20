import type { CatalogItem, DesktopApi, FloorView, GuestHit, PayLine, PrintJobView, Snapshot, Ticket } from "../bindings/types";
import { allowCombo, changeFromCash, paidTotal } from "../domain/pay";
import { computeTicketTotals } from "../domain/totals";

const soup: CatalogItem = {
  id: "i1",
  name: "Şorba",
  plu: "S1",
  priceAzn: 5,
  portions: [{ id: "p1", name: "Böyük", priceAzn: 7 }],
  modifierGroups: [
    {
      id: "g1",
      name: "Ölçü",
      minSelect: 1,
      maxSelect: 1,
      required: true,
      modifiers: [{ id: "m1", name: "Böyük", priceDeltaAzn: 1 }],
    },
  ],
};

const base: Snapshot = {
  version: "0.1.2",
  language: "az",
  phase: "connect",
  orgCode: "",
  baseURL: "",
  errorCode: "",
  retryAfter: "",
  deviceStatus: "",
  statusReason: "",
  profile: "CASHIER",
  kiosk: false,
  technicalMode: false,
  offline: false,
  outbox: 0,
  policyAt: "",
  fiscal: "NOT_CONFIGURED",
  printersReady: 0,
  printersTotal: 0,
  apiVersion: "1",
  minClientVersion: "0.1.0",
  versionMismatch: false,
  serverOlder: false,
  switches: {
    "payments.bankRefFieldsEnabled": "false",
    "payments.bankSlipReconcileMode": "DAILY_TOTAL",
    "fiscal.cashlessEntryMode": "MANUAL_TENDER",
    "payments.allowedSplitCombos": "ALL",
  },
  outletName: "",
  deviceId: "",
  printers: [],
  journal: [],
  printUnknown: false,
  localPrinter: "",
  paymentMethods: [
    { code: "CASH", label: "Nağd", fiscalHint: "CASH" },
    { code: "CARD", label: "Kart", fiscalHint: "CARD" },
  ],
  permissions: ["api:tickets.pay", "api:tickets.room_charge"],
  fiscalWarning: "",
  shiftFiscalNote: "",
};

function scenario(): Partial<Snapshot> {
  const params = new URLSearchParams(window.location.search);
  const name = params.get("scenario") ?? "loggedOut";
  const language = params.get("lang") ?? "az";
  const extra: Partial<Snapshot> = { language };
  if (name === "pendingApproval") return { ...extra, phase: "pending", baseURL: "https://pos.example.test", orgCode: "100" };
  if (
    name === "cashier" ||
    name === "cashierRows5" ||
    name === "noLocalPrinter" ||
    name === "usbUnpluggedMidJob" ||
    name === "bankRef" ||
    name === "ecrDirect" ||
    name === "paySplit" ||
    name === "manager" ||
    name === "hub"
  ) {
    const switches = { ...base.switches };
    if (name === "bankRef") switches["payments.bankRefFieldsEnabled"] = "true";
    if (name === "ecrDirect") switches["fiscal.cashlessEntryMode"] = "ECR_DIRECT";
    return {
      ...extra,
      phase: "ready",
      baseURL: "https://pos.example.test",
      deviceStatus: "ACTIVE",
      profile: name === "manager" ? "MANAGER" : "CASHIER",
      policyAt: "2026-12-11T08:00:00Z",
      printers: [{ id: "p1", name: "Adisyon", kind: "USB", widthMm: 80, codePage: "CP857", host: "", port: 0, status: "ready", drawerPin: 0 }],
      printersReady: 1,
      printersTotal: 1,
      outletName: "Main",
      deviceId: "dev-1",
      localPrinter: name === "noLocalPrinter" ? "" : "Adisyon",
      fiscal: name === "hub" ? "VIA_HOTEL_HUB" : "NOT_CONFIGURED",
      switches,
      permissions:
        name === "manager"
          ? [
              "api:tickets.pay",
              "api:tickets.room_charge",
              "api:tickets.closed_tender_change",
              "api:tickets.transfer_paid_to_room",
              "api:tickets.payment_override",
              "api:tickets.card_refund",
            ]
          : ["api:tickets.pay", "api:tickets.room_charge"],
    };
  }
  if (name === "offline") {
    return {
      ...extra,
      phase: "ready",
      offline: true,
      outbox: 12,
      policyAt: "2026-12-11T07:00:00Z",
      deviceStatus: "ACTIVE",
      localPrinter: "Adisyon",
      permissions: ["api:tickets.pay", "api:tickets.room_charge"],
    };
  }
  if (name === "waiterKiosk") return { ...extra, phase: "ready", profile: "WAITER_KIOSK", kiosk: true, deviceStatus: "ACTIVE", localPrinter: "Adisyon" };
  if (name === "tableConflict") {
    return {
      ...extra,
      phase: "ready",
      baseURL: "https://pos.example.test",
      deviceStatus: "ACTIVE",
      profile: "CASHIER",
      policyAt: "2026-12-11T08:00:00Z",
      localPrinter: "Adisyon",
    };
  }
  if (name === "versionMismatch") return { ...extra, phase: "ready", versionMismatch: true, deviceStatus: "ACTIVE" };
  return { ...extra, phase: "connect" };
}

let state: Snapshot = { ...base, ...scenario() };
let testPages = 0;
let seq = 1;
const jobs: PrintJobView[] = [];
const floor: FloorView = {
  halls: [{ id: "h1", name: "Əsas" }],
  tables: [
    { id: "tb1", hallId: "h1", code: "T1", name: "T1", seats: 4, posX: 10, posY: 10, status: "FREE", ticketId: "", guests: 0, waiter: "", openedAt: "" },
    { id: "tb2", hallId: "h1", code: "T2", name: "T2", seats: 2, posX: 120, posY: 10, status: "FREE", ticketId: "", guests: 0, waiter: "", openedAt: "" },
  ],
  tickets: [],
  conflicts: [],
  catalog: { categories: [{ id: "c1", name: "Yemək", items: [soup] }] },
};

function paint() {
  for (const table of floor.tables) {
    table.status = "FREE";
    table.ticketId = "";
    table.guests = 0;
    table.waiter = "";
  }
  for (const ticket of floor.tickets) {
    if (ticket.status !== "OPEN" || !ticket.tableId) continue;
    const table = floor.tables.find((row) => row.id === ticket.tableId);
    if (!table) continue;
    table.ticketId = ticket.id;
    table.guests = ticket.guests;
    table.waiter = ticket.waiter;
    table.status = ticket.precheck ? "PRECHECK" : "OCCUPIED";
    table.openedAt = ticket.openedAt;
  }
}

function ticketOf(id: string): Ticket {
  const ticket = floor.tickets.find((row) => row.id === id);
  if (!ticket) throw new Error("ticket_not_open");
  return ticket;
}

function retotal(ticket: Ticket) {
  ticket.totalAzn = computeTicketTotals(
    ticket.lines.map((line) => ({ qty: line.qty, unitPriceAzn: line.unitPriceAzn, kitchenStatus: line.kitchenStatus })),
    ticket.discountPercent,
  ).totalAzn;
}

export function testPageCount() {
  return testPages;
}

export const api: DesktopApi = {
  async getSnapshot() {
    return state;
  },
  async connectOrg(code) {
    if (code === "403") {
      state = { ...state, errorCode: "org_suspended" };
      return;
    }
    if (code === "429") {
      state = { ...state, errorCode: "rate_limited", retryAfter: "15" };
      return;
    }
    state = { ...state, phase: "login", orgCode: code, baseURL: "https://pos.example.test", errorCode: "" };
  },
  async login() {
    state = { ...state, phase: "pending" };
  },
  async endShift() {
    state = { ...state, phase: "login" };
  },
  async beginQuit() {
    state = { ...state, errorCode: "quit_confirmed" };
  },
  async setLanguage(language) {
    state = { ...state, language };
  },
  async setTechnicalMode(technicalMode) {
    state = { ...state, technicalMode };
  },
  async setManualServerURL(url) {
    if (!state.technicalMode) throw new Error("technical_mode_required");
    state = { ...state, baseURL: url };
  },
  async printTestPage() {
    testPages += 1;
    state = { ...state, journal: [...(state.journal ?? []), { code: "print.test", count: 1, message: "test page" }] };
  },
  async retryOutbox() {
    state = { ...state, outbox: 0 };
  },
  async getFloor() {
    return structuredClone(floor);
  },
  async openTable(tableId, guests) {
    const id = `t${seq++}`;
    const table = floor.tables.find((row) => row.id === tableId);
    floor.tickets.push({
      id,
      tableId,
      tableCode: table?.code ?? "",
      hallId: table?.hallId ?? "",
      status: "OPEN",
      waiter: "Ali",
      guests,
      openedAt: "2026-12-20T10:00:00Z",
      discountPercent: 0,
      totalAzn: 0,
      precheck: false,
      quick: !tableId,
      lines: [],
    });
    paint();
    return id;
  },
  async quickCheck() {
    return api.openTable("", 1);
  },
  async addLine(ticketId, plu, qty, portionPrice, modifiersJson, notes, seat, course) {
    const item = soup.plu === plu ? soup : null;
    if (!item) throw new Error("item_not_found");
    const mods = modifiersJson ? (JSON.parse(modifiersJson) as { modifierId: string; name: string; priceDeltaAzn: number; qty: number }[]) : [];
    if (item.modifierGroups.some((group) => group.required && mods.length < Math.max(1, group.minSelect))) {
      throw new Error("modifier_required");
    }
    const ticket = ticketOf(ticketId);
    const unit = (portionPrice > 0 ? portionPrice : item.priceAzn) + mods.reduce((sum, mod) => sum + mod.priceDeltaAzn, 0);
    ticket.lines.push({
      id: `l${seq++}`,
      description: item.name,
      qty,
      unitPriceAzn: unit,
      notes,
      seatNo: seat,
      courseNumber: course,
      kitchenStatus: "NEW",
      menuItemPlu: plu,
      modifiers: mods,
    });
    retotal(ticket);
  },
  async fireCourse(ticketId, course) {
    const ticket = ticketOf(ticketId);
    for (const line of ticket.lines) {
      if (line.kitchenStatus === "NEW" && line.courseNumber !== 0 && (course === 0 || line.courseNumber === course)) {
        line.kitchenStatus = "FIRED";
      }
    }
  },
  async voidLine(ticketId, lineId, reason) {
    const ticket = ticketOf(ticketId);
    const line = ticket.lines.find((row) => row.id === lineId);
    if (!line) throw new Error("line_not_found");
    if (line.kitchenStatus !== "NEW" && !reason) throw new Error("void_reason_required");
    line.kitchenStatus = "VOID";
    retotal(ticket);
  },
  async discount(ticketId, percent) {
    const ticket = ticketOf(ticketId);
    ticket.discountPercent = percent;
    retotal(ticket);
  },
  async moveTable(ticketId, tableId) {
    const ticket = ticketOf(ticketId);
    ticket.tableId = tableId;
    ticket.tableCode = floor.tables.find((row) => row.id === tableId)?.code ?? "";
    paint();
  },
  async mergeTables(targetId, sourceId) {
    const target = ticketOf(targetId);
    const source = ticketOf(sourceId);
    target.lines.push(...source.lines);
    source.status = "CLOSED";
    retotal(target);
    paint();
  },
  async bindLocalPrinter(name) {
    state = { ...state, localPrinter: name };
  },
  async previewPrecheck(ticketId) {
    const ticket = ticketOf(ticketId);
    return `ÖN ÇEK ${ticket.tableCode}\nCƏM ${ticket.totalAzn.toFixed(2)}`;
  },
  async printPrecheck(ticketId, printerName, reprint) {
    const name = printerName || state.localPrinter || "";
    if (!name) throw new Error("printer_unbound");
    const params = new URLSearchParams(window.location.search);
    const unknown = params.get("scenario") === "usbUnpluggedMidJob";
    const job: PrintJobView = {
      clientPrintJobId: `pj${seq++}`,
      status: unknown ? "UNKNOWN" : "DONE",
      reprint,
      lastError: unknown ? "UNKNOWN" : "",
    };
    jobs.push(job);
    if (unknown) state = { ...state, printUnknown: true, printersReady: 0 };
    const ticket = ticketOf(ticketId);
    ticket.precheck = true;
    paint();
    if (unknown) throw new Error("UNKNOWN");
    return job;
  },
  async listPrintJobs() {
    return jobs;
  },
  async listStaff() {
    return [
      { id: "w1", staffCode: "W1", fullName: "Ali", pinRole: "WAITER" },
      { id: "mgr", staffCode: "M1", fullName: "Manager", pinRole: "MANAGER" },
    ];
  },
  async switchWaiterPin() {
    return;
  },
  async unlockManagerPin(_staffId, pin) {
    if (pin !== "2468") throw new Error("pin_failed");
  },
  async listPaymentMethods() {
    return state.paymentMethods ?? [];
  },
  async prepareCard() {
    const mode = state.switches["fiscal.cashlessEntryMode"] ?? "MANUAL_TENDER";
    if (mode === "ECR_DIRECT" || mode === "SMARTPOS") throw new Error("terminal_driver_missing");
    return "manual";
  },
  async payAndClose(ticketId, linesJson) {
    const parsed = JSON.parse(linesJson) as PayLine[] | { lines: PayLine[]; manualTender?: boolean };
    const lines = Array.isArray(parsed) ? parsed : parsed.lines;
    const manual = !Array.isArray(parsed) && parsed.manualTender;
    const mode = state.switches["fiscal.cashlessEntryMode"] ?? "MANUAL_TENDER";
    if (!manual && (mode === "ECR_DIRECT" || mode === "SMARTPOS") && lines.some((line) => line.method === "CARD")) {
      throw new Error("terminal_driver_missing");
    }
    const ticket = ticketOf(ticketId);
    if (!allowCombo(state.switches["payments.allowedSplitCombos"] ?? "ALL", lines) || paidTotal(lines) + 0.001 < ticket.totalAzn) {
      throw new Error("split_not_allowed");
    }
    const bankOn = state.switches["payments.bankRefFieldsEnabled"] === "true";
    ticket.payments = lines.map((line, index) => ({
      id: `pay${seq++}${index}`,
      method: line.method,
      amountAzn: line.amount,
      cashTendered: line.cashTendered ?? 0,
      rrn: bankOn ? line.rrn : undefined,
      authCode: bankOn ? line.authCode : undefined,
      status: "APPROVED",
    }));
    ticket.changeAzn = changeFromCash(lines);
    ticket.status = "CLOSED";
    ticket.fiscalRoute = state.fiscal;
    ticket.fiscalStatus = state.fiscal === "NOT_CONFIGURED" ? "NOT_CONFIGURED" : "PENDING";
    if (ticket.fiscalStatus === "NOT_CONFIGURED") {
      state = { ...state, fiscalWarning: "NOT_CONFIGURED", shiftFiscalNote: "NOT_CONFIGURED" };
    }
    paint();
    if (!state.localPrinter) throw new Error("printer_unbound");
    const job: PrintJobView = { clientPrintJobId: `pj${seq++}`, status: "DONE", reprint: false, lastError: "" };
    jobs.push(job);
    return job;
  },
  async previewReceipt(ticketId) {
    const ticket = floor.tickets.find((row) => row.id === ticketId);
    return `ÖDƏNİŞ QƏBZİ\nCƏM ${ticket?.totalAzn.toFixed(2) ?? "0.00"}\nQeyri-fiskal qəbz`;
  },
  async deferToHub(ticketId) {
    if (state.offline) throw new Error("offline_forbidden");
    const ticket = ticketOf(ticketId);
    ticket.status = "PENDING_HUB";
    ticket.hotelPending = true;
    ticket.fiscalRoute = "VIA_HOTEL_HUB";
    ticket.fiscalStatus = "DELEGATED_HOTEL";
    paint();
  },
  async searchInHouse(query) {
    if (state.offline) throw new Error("offline_forbidden");
    const guests: GuestHit[] = [{ reservationId: "res-201", roomNumber: query || "201", guestName: "Qonaq", allowRoomCharge: true, creditLimit: 500 }];
    return guests;
  },
  async roomCharge(ticketId, reservationId, roomNumber, guestName, signaturePng, paper) {
    if (state.offline) throw new Error("offline_forbidden");
    if (!paper && !signaturePng) throw new Error("signature_required");
    const ticket = ticketOf(ticketId);
    ticket.status = "CLOSED";
    ticket.reservationId = reservationId;
    ticket.roomNumber = roomNumber;
    ticket.guestName = guestName;
    ticket.fiscalRoute = "HOTEL_FOLIO";
    ticket.fiscalStatus = "NOT_REQUIRED";
    paint();
  },
  async listClosedChecks() {
    return floor.tickets.filter((row) => row.status !== "OPEN");
  },
  async changeTender(ticketId, _paymentsJson, pin, reason) {
    if (state.offline) throw new Error("offline_forbidden");
    if (state.profile !== "MANAGER" && !(state.permissions ?? []).includes("api:tickets.closed_tender_change")) throw new Error("forbidden");
    if (!pin || !reason) throw new Error("pin_reason_required");
    const ticket = floor.tickets.find((row) => row.id === ticketId);
    if (!ticket) throw new Error("ticket_not_closed");
    ticket.payments = [{ id: `pay${seq++}`, method: "CARD", amountAzn: ticket.totalAzn, cashTendered: 0, status: "APPROVED" }];
  },
  async transferPaidToRoom(ticketId, reservationId, roomNumber, pin, reason) {
    if (state.offline) throw new Error("offline_forbidden");
    if (state.profile !== "MANAGER" && !(state.permissions ?? []).includes("api:tickets.transfer_paid_to_room")) throw new Error("forbidden");
    if (!pin || !reason) throw new Error("pin_reason_required");
    const ticket = floor.tickets.find((row) => row.id === ticketId);
    if (!ticket) throw new Error("ticket_not_closed");
    ticket.reservationId = reservationId;
    ticket.roomNumber = roomNumber;
  },
  async refundClosed(ticketId, paymentId, refundMethod, pin, reason) {
    if (state.offline) throw new Error("offline_forbidden");
    if (state.profile !== "MANAGER" && !(state.permissions ?? []).includes("api:tickets.payment_override")) throw new Error("forbidden");
    if (!pin || !reason) throw new Error("pin_reason_required");
    const ticket = floor.tickets.find((row) => row.id === ticketId);
    if (!ticket) throw new Error("ticket_not_closed");
    if (ticket.hotelPending) throw new Error("reception_only");
    const row = ticket.payments?.find((item) => item.id === paymentId) ?? ticket.payments?.[0];
    if (row) row.status = "REFUNDED";
    void refundMethod;
    if (!state.localPrinter) throw new Error("printer_unbound");
    const job: PrintJobView = { clientPrintJobId: `pj${seq++}`, status: "DONE", reprint: false, lastError: "" };
    jobs.push(job);
    return job;
  },
  async retryFiscal(ticketId, pin) {
    if (!pin) throw new Error("pin_reason_required");
    const ticket = floor.tickets.find((row) => row.id === ticketId);
    if (!ticket || ticket.fiscalStatus !== "PENDING") throw new Error("not_pending");
    ticket.fiscalStatus = "DONE";
  },
};

if (new URLSearchParams(typeof window === "undefined" ? "" : window.location.search).get("scenario") === "paySplit") {
  floor.tickets.push({
    id: "split-1",
    tableId: "tb1",
    tableCode: "T1",
    hallId: "h1",
    status: "OPEN",
    waiter: "Ali",
    guests: 2,
    openedAt: "2026-12-20T10:00:00Z",
    discountPercent: 0,
    totalAzn: 100,
    precheck: false,
    quick: false,
    lines: [{ id: "l-split", description: "Set", qty: 1, unitPriceAzn: 100, notes: "", seatNo: 1, courseNumber: 1, kitchenStatus: "FIRED", menuItemPlu: "S1", modifiers: [] }],
  });
  paint();
}

if (new URLSearchParams(typeof window === "undefined" ? "" : window.location.search).get("scenario") === "manager") {
  floor.tickets.push({
    id: "closed-1",
    tableId: "",
    tableCode: "T9",
    hallId: "h1",
    status: "CLOSED",
    waiter: "Ali",
    guests: 2,
    openedAt: "2026-12-20T09:00:00Z",
    discountPercent: 0,
    totalAzn: 50,
    precheck: true,
    quick: true,
    fiscalRoute: "DIRECT",
    fiscalStatus: "PENDING",
    payments: [{ id: "pay-closed", method: "CARD", amountAzn: 50, cashTendered: 0, status: "APPROVED" }],
    lines: [],
  });
}

if (new URLSearchParams(typeof window === "undefined" ? "" : window.location.search).get("scenario") === "tableConflict") {
  floor.conflicts.push({
    tableId: "tb1",
    localJson: "{\"ticket\":\"local\"}",
    remoteJson: "{\"code\":\"TABLE_CONFLICT\"}",
    clientOpId: "op-conflict",
  });
}
