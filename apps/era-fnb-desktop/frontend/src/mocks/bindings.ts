import type { CatalogItem, DesktopApi, FloorView, GuestHit, KdsLine, PayLine, PrintJobView, ShiftView, Snapshot, Ticket, UpdateView } from "../bindings/types";
import { allowCombo, changeFromCash, paidTotal } from "../domain/pay";
import { computeTicketTotals } from "../domain/totals";

function dishPhoto(label: string, fill: string) {
  return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="160" height="100"><rect width="160" height="100" fill="${fill}"/><text x="80" y="56" text-anchor="middle" fill="#2C3E50" font-size="16">${label}</text></svg>`)}`;
}

const soup: CatalogItem = {
  id: "i1",
  name: "Şorba",
  plu: "S1",
  priceAzn: 5,
  imageUrl: dishPhoto("Şorba", "#EAF3FB"),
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
  version: "0.1.4",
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
  staffName: "",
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
    name === "hub" ||
    name === "viaHotelHub" ||
    name === "kassaNotConfigured" ||
    name === "cashierRows500" ||
    name === "printersPilot3usb1kitchen" ||
    name === "kitchenDown" ||
    name === "printRelay" ||
    name === "printerDown" ||
    name === "kds" ||
    name === "kdsSse" ||
    name === "shift" ||
    name === "shiftNone" ||
    name === "shiftOutbox" ||
    name === "perSlip" ||
    name === "updateAvailable"
  ) {
    const switches = { ...base.switches };
    if (name === "bankRef") switches["payments.bankRefFieldsEnabled"] = "true";
    if (name === "ecrDirect") switches["fiscal.cashlessEntryMode"] = "ECR_DIRECT";
    const kitchenNet = ["printersPilot3usb1kitchen", "kitchenDown", "printRelay", "kds", "kdsSse", "cashier", "printerDown"].includes(name);
    const kitchenDown = name === "kitchenDown" || name === "printerDown";
    return {
      ...extra,
      phase: "ready",
      baseURL: "https://pos.example.test",
      deviceStatus: "ACTIVE",
      profile: name === "manager" || name === "perSlip" || name === "updateAvailable" ? "MANAGER" : name === "kds" || name === "kdsSse" ? "KDS" : "CASHIER",
      outbox: name === "shiftOutbox" ? 3 : 0,
      policyAt: "2026-12-11T08:00:00Z",
      printers: kitchenNet
        ? [
            { id: "p1", name: "Adisyon", kind: "USB", widthMm: 80, codePage: "CP857", host: "", port: 0, status: "ready", drawerPin: 0 },
            { id: "kit1", name: "Kitchen", kind: "NETWORK", widthMm: 80, codePage: "CP857", host: "127.0.0.1", port: 9100, status: kitchenDown ? "down" : "ready" },
          ]
        : [{ id: "p1", name: "Adisyon", kind: "USB", widthMm: 80, codePage: "CP857", host: "", port: 0, status: "ready", drawerPin: 0 }],
      printersReady: kitchenDown ? 1 : kitchenNet ? 2 : 1,
      printersTotal: kitchenNet ? 2 : 1,
      kitchenAlert: name === "kitchenDown" ? "kitchen_down" : "",
      printRoutes: [{ documentType: "KITCHEN_TICKET", station: "MAIN", categoryId: "", printerId: "kit1", copies: 1, hallId: "", deviceId: "" }],
      kdsWarnMin: 10,
      kdsLateMin: 20,
      outletName: "Main",
      deviceId: "dev-1",
      localPrinter: name === "noLocalPrinter" ? "" : "Adisyon",
      fiscal: name === "hub" || name === "viaHotelHub" ? "VIA_HOTEL_HUB" : "NOT_CONFIGURED",
      switches: name === "perSlip" ? { ...switches, "payments.bankSlipReconcileMode": "PER_SLIP" } : switches,
      permissions:
        name === "manager" || name === "perSlip" || name === "updateAvailable"
          ? [
              "api:tickets.pay",
              "api:tickets.room_charge",
              "api:tickets.closed_tender_change",
              "api:tickets.transfer_paid_to_room",
              "api:tickets.payment_override",
              "api:tickets.card_refund",
              "api:shifts.open",
              "api:shifts.close",
              "screen:sales",
            ]
          : ["api:tickets.pay", "api:tickets.room_charge", "api:shifts.open", "api:shifts.close", "screen:sales"],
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
const kds: KdsLine[] = [];
let shiftState: ShiftView = {
  status: "OPEN",
  shiftId: "shift-1",
  openedAt: "2026-12-20T08:02:00Z",
  openingCash: 100,
  expected: 120,
  counted: null,
  variance: null,
  cashSales: 20,
  cashInTotal: 0,
  dropsTotal: 0,
  reconcileMode: "DAILY_TOTAL",
  openTickets: 0,
  pendingHub: 0,
  salesTotal: 50,
  checkCount: 3,
  hotelNote: "",
  fiscalNote: "Kassa qoşulmayıb",
  tenders: [
    { name: "CASH", count: 2, total: 20 },
    { name: "CARD", count: 1, total: 30 },
  ],
  waiters: [{ name: "Ali", count: 3, total: 50 }],
  halls: [{ name: "Əsas", count: 3, total: 50 }],
  roomCharge: [],
  cardSlips: [{ id: "pay-1", amountAzn: 30, operationRef: "" }],
  dayClose: null,
  offlineBlocked: false,
  outboxBlocked: false,
};

const salad: CatalogItem = {
  id: "i2",
  name: "Salata",
  plu: "S2",
  priceAzn: 8,
  imageUrl: dishPhoto("Salata", "#E8F8F0"),
  portions: [],
  modifierGroups: [],
};
const tea: CatalogItem = {
  id: "i3",
  name: "Çay",
  plu: "S3",
  priceAzn: 3,
  imageUrl: dishPhoto("Çay", "#FEF5E7"),
  portions: [],
  modifierGroups: [],
};
const kebab: CatalogItem = {
  id: "i4",
  name: "Kabab",
  plu: "S4",
  priceAzn: 14,
  imageUrl: dishPhoto("Kabab", "#FDEDEC"),
  portions: [],
  modifierGroups: [],
};
const dolma: CatalogItem = {
  id: "i5",
  name: "Dolma",
  plu: "S5",
  priceAzn: 12,
  imageUrl: dishPhoto("Dolma", "#F5EEF8"),
  portions: [],
  modifierGroups: [],
};

const floor: FloorView = {
  halls: [
    { id: "h1", name: "Əsas" },
    { id: "h2", name: "Terras" },
    { id: "h3", name: "VIP" },
  ],
  tables: [
    { id: "tb1", hallId: "h1", code: "T1", name: "T1", seats: 4, posX: 10, posY: 10, status: "FREE", ticketId: "", guests: 0, waiter: "", openedAt: "" },
    { id: "tb2", hallId: "h1", code: "T2", name: "T2", seats: 2, posX: 120, posY: 10, status: "FREE", ticketId: "", guests: 0, waiter: "", openedAt: "" },
    { id: "tb3", hallId: "h1", code: "T3", name: "T3", seats: 4, posX: 10, posY: 80, status: "FREE", ticketId: "", guests: 0, waiter: "", openedAt: "" },
    { id: "tb4", hallId: "h2", code: "T4", name: "T4", seats: 6, posX: 10, posY: 10, status: "FREE", ticketId: "", guests: 0, waiter: "", openedAt: "" },
    ...Array.from({ length: 26 }, (_, index) => {
      const n = index + 5;
      const hallId = n % 5 === 0 ? "h3" : n % 3 === 0 ? "h2" : "h1";
      return {
        id: `tb${n}`,
        hallId,
        code: `T${n}`,
        name: `T${n}`,
        seats: 4,
        posX: 10,
        posY: 10,
        status: n === 29 ? "RESERVED" : "FREE",
        ticketId: "",
        guests: 0,
        waiter: "",
        openedAt: "",
      };
    }),
  ],
  tickets: [],
  conflicts: [],
  outlets: [
    { id: "out-1", name: "Main hall", shiftOpen: true, openTables: 8, openTotalAzn: 186.5 },
    { id: "out-2", name: "Garden terrace", shiftOpen: true, openTables: 3, openTotalAzn: 64 },
    { id: "out-3", name: "Lobby cafe", shiftOpen: false, openTables: 0, openTotalAzn: 0 },
  ],
  catalog: {
    categories: [
      { id: "c1", name: "Yemək", items: [soup, salad, kebab, dolma] },
      { id: "c2", name: "İçki", items: [tea] },
    ],
  },
};

function paint() {
  for (const table of floor.tables) {
    table.status = table.status === "RESERVED" ? "RESERVED" : "FREE";
    table.ticketId = "";
    table.guests = 0;
    table.waiter = "";
  }
  for (const ticket of floor.tickets) {
    if ((ticket.status !== "OPEN" && ticket.status !== "HELD") || !ticket.tableId) continue;
    const table = floor.tables.find((row) => row.id === ticket.tableId);
    if (!table) continue;
    table.ticketId = ticket.id;
    table.guests = ticket.guests;
    table.waiter = ticket.waiter;
    table.status = ticket.status === "HELD" ? "AWAITING" : ticket.precheck ? "PRECHECK" : "OCCUPIED";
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
  async staffPinLogin(_login, _pin) {
    state = { ...state, phase: "ready", staffName: "Ali", permissions: ["api:tickets.open"] };
  },
  async endShift() {
    state = { ...state, phase: "staff", staffName: "" };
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
    const item = floor.catalog.categories.flatMap((row) => row.items).find((row) => row.plu === plu) ?? null;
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
  async fireUnsentItems(ticketId) {
    const ticket = ticketOf(ticketId);
    for (const line of ticket.lines) {
      if (line.kitchenStatus === "NEW" && line.courseNumber !== 0) line.kitchenStatus = "FIRED";
    }
  },
  async syncStaffSession() {
    return;
  },
  async fireCourse(ticketId, course) {
    const ticket = ticketOf(ticketId);
    for (const line of ticket.lines) {
      if (line.kitchenStatus === "NEW" && line.courseNumber !== 0 && (course === 0 || line.courseNumber === course)) {
        line.kitchenStatus = "FIRED";
        kds.push({
          lineId: line.id,
          ticketId,
          tableCode: ticket.tableCode,
          description: line.description,
          qty: line.qty,
          station: "MAIN",
          kitchenStatus: "FIRED",
          firedAt: "2026-12-20T10:00:00Z",
          minutes: 1,
          band: "fresh",
        });
      }
    }
    const params = new URLSearchParams(window.location.search);
    const down = params.get("scenario") === "kitchenDown";
    jobs.push({
      clientPrintJobId: `kj${seq++}`,
      status: down ? "ERROR" : "DONE",
      reprint: false,
      lastError: down ? "kitchen_down" : "",
      printerId: "kit1",
      documentType: "KITCHEN_TICKET",
      ticketId,
    });
    if (down) state = { ...state, kitchenAlert: "kitchen_down", printersReady: 1 };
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
      { id: "w1", staffCode: "W1", fullName: "Ali", pinRole: "WAITER", hasAccessCard: true, accessCardLast4: "1111" },
      { id: "mgr", staffCode: "M1", fullName: "Manager", pinRole: "MANAGER", hasAccessCard: false, accessCardLast4: null },
    ];
  },
  async switchWaiterPin() {
    return;
  },
  async switchWaiterCard() {
    return;
  },
  async bindStaffCard() {
    return;
  },
  async revokeStaffCard() {
    return;
  },
  async unlockManagerPin(_login, pin) {
    if (pin !== "2468") throw new Error("invalid_login_or_pin");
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
  async reprintKitchen(ticketId) {
    jobs.push({ clientPrintJobId: `kr${seq++}`, status: "DONE", reprint: true, lastError: "", printerId: "kit1", documentType: "KITCHEN_TICKET", ticketId });
  },
  async retryPrintJob(jobId) {
    const job = jobs.find((row) => row.clientPrintJobId === jobId);
    if (!job) throw new Error("print_job_not_found");
    if (job.status === "UNKNOWN") throw new Error("UNKNOWN");
    job.status = "DONE";
    job.lastError = "";
    state = { ...state, kitchenAlert: "", printersReady: state.printersTotal };
    return job;
  },
  async redirectPrintJob(jobId, printerId) {
    const job = jobs.find((row) => row.clientPrintJobId === jobId);
    if (!job) throw new Error("print_job_not_found");
    job.printerId = printerId;
    job.status = "DONE";
    job.reprint = true;
    job.lastError = "";
    state = { ...state, kitchenAlert: "" };
  },
  async sendPrintJobToKds(jobId) {
    const job = jobs.find((row) => row.clientPrintJobId === jobId);
    if (!job) throw new Error("print_job_not_found");
    job.lastError = "sent_to_kds";
    state = { ...state, kitchenAlert: "" };
  },
  async listKds() {
    return kds.filter((row) => row.kitchenStatus !== "SERVED");
  },
  async bumpKds(lineId, status) {
    const row = kds.find((item) => item.lineId === lineId);
    if (!row) throw new Error("line_not_found");
    row.kitchenStatus = status;
  },
  async listWindowsPrinters() {
    return ["Adisyon", "KitchenUSB"];
  },
  async getShift() {
    const mode = state.switches["payments.bankSlipReconcileMode"] ?? "DAILY_TOTAL";
    return {
      ...shiftState,
      reconcileMode: mode,
      offlineBlocked: state.offline,
      outboxBlocked: state.outbox > 0,
      hotelNote: state.fiscal === "VIA_HOTEL_HUB" ? "VIA_HOTEL_HUB: fiskal otel tərəfindən" : "",
    };
  },
  async openCashShift(openingCash) {
    shiftState = { ...shiftState, status: "OPEN", openingCash, expected: openingCash };
  },
  async cashMove(kind, amount) {
    if (kind === "IN") shiftState = { ...shiftState, cashInTotal: shiftState.cashInTotal + amount, expected: shiftState.expected + amount };
    else shiftState = { ...shiftState, dropsTotal: shiftState.dropsTotal + amount, expected: shiftState.expected - amount };
  },
  async closeCashShift(countedCash) {
    if (state.offline) throw new Error("offline");
    if (state.outbox > 0) throw new Error("outbox_pending");
    if (!state.localPrinter) throw new Error("printer_unbound");
    shiftState = { ...shiftState, status: "CLOSED", counted: countedCash, variance: countedCash - shiftState.expected };
    return { clientPrintJobId: "z-1", status: "DONE", reprint: false, lastError: "", documentType: "Z_REPORT" };
  },
  async printXReport(reprint) {
    if (state.offline) throw new Error("offline");
    if (!state.localPrinter) throw new Error("printer_unbound");
    return { clientPrintJobId: reprint ? "x-2" : "x-1", status: "DONE", reprint, lastError: "", documentType: "XZ_REPORT" };
  },
  async saveDayClose(witnessesJson) {
    if (state.profile !== "MANAGER") throw new Error("manager_required");
    if (state.outbox > 0) throw new Error("outbox_pending");
    if (!state.localPrinter) throw new Error("printer_unbound");
    const witnesses = JSON.parse(witnessesJson) as Record<string, string>;
    shiftState = {
      ...shiftState,
      dayClose: {
        businessDate: "2026-12-20",
        cashierName: "Ali",
        cashAzn: 20,
        cardAzn: 30,
        roomAzn: 0,
        ikramAzn: 0,
        cariAzn: 0,
        refundAzn: 0,
        shiftOpenWitness: witnesses.shiftOpenWitness ?? "",
        countWitness: witnesses.countWitness ?? "",
        chiefCashierName: witnesses.chiefCashierName ?? "",
        accountantName: witnesses.accountantName ?? "",
        hotelNote: "",
        status: "DRAFT",
      },
    };
    return { clientPrintJobId: "day-1", status: "DONE", reprint: false, lastError: "", documentType: "DAY_CLOSE" };
  },
  async saveCardSettlement(terminalTotal) {
    shiftState = { ...shiftState, variance: shiftState.salesTotal - terminalTotal };
  },
  async checkForUpdates(): Promise<UpdateView> {
    const name = new URLSearchParams(window.location.search).get("scenario");
    if (name === "updateAvailable") return { available: true, version: "0.1.5", status: "available", error: "" };
    return { available: false, version: "", status: "idle", error: "" };
  },
  async applyUpdate() {
    if (state.profile !== "MANAGER") throw new Error("manager_required");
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

if (new URLSearchParams(typeof window === "undefined" ? "" : window.location.search).get("scenario") === "kdsSse") {
  window.setTimeout(() => {
    kds.push({
      lineId: "kds-sse",
      ticketId: "t-sse",
      tableCode: "T1",
      description: "Şorba",
      qty: 1,
      station: "MAIN",
      kitchenStatus: "FIRED",
      firedAt: "2026-12-20T10:00:00Z",
      minutes: 0,
      band: "fresh",
    });
  }, 400);
}

if (new URLSearchParams(typeof window === "undefined" ? "" : window.location.search).get("scenario") === "kds") {
  kds.push(
    {
      lineId: "kds-1",
      ticketId: "t-kds",
      tableCode: "T1",
      description: "Şorba",
      qty: 1,
      station: "MAIN",
      kitchenStatus: "FIRED",
      firedAt: "2026-12-20T10:00:00Z",
      minutes: 3,
      band: "fresh",
    },
    {
      lineId: "kds-2",
      ticketId: "t-kds-2",
      tableCode: "T3",
      description: "Kabab",
      qty: 2,
      station: "GRILL",
      kitchenStatus: "IN_PREP",
      firedAt: "2026-12-20T09:45:00Z",
      minutes: 14,
      band: "warn",
    },
    {
      lineId: "kds-3",
      ticketId: "t-kds-3",
      tableCode: "T4",
      description: "Salata",
      qty: 1,
      station: "COLD",
      kitchenStatus: "FIRED",
      firedAt: "2026-12-20T09:20:00Z",
      minutes: 24,
      band: "late",
    },
  );
}

if (new URLSearchParams(typeof window === "undefined" ? "" : window.location.search).get("scenario") === "cashier") {
  floor.tickets.push(
    {
      id: "occ-3",
      tableId: "tb3",
      tableCode: "T3",
      hallId: "h1",
      status: "OPEN",
      waiter: "Ali",
      guests: 3,
      openedAt: "2026-12-20T09:40:00Z",
      discountPercent: 0,
      totalAzn: 14,
      precheck: false,
      quick: false,
      lines: [{ id: "l-occ", description: "Kabab", qty: 1, unitPriceAzn: 14, notes: "", seatNo: 1, courseNumber: 1, kitchenStatus: "FIRED", menuItemPlu: "S4", modifiers: [] }],
    },
    {
      id: "occ-6",
      tableId: "tb6",
      tableCode: "T6",
      hallId: "h1",
      status: "OPEN",
      waiter: "Leyla",
      guests: 2,
      openedAt: "2026-12-20T10:02:00Z",
      discountPercent: 0,
      totalAzn: 42,
      precheck: true,
      quick: false,
      lines: [{ id: "l-6", description: "Dolma", qty: 2, unitPriceAzn: 12, notes: "", seatNo: 1, courseNumber: 1, kitchenStatus: "FIRED", menuItemPlu: "S5", modifiers: [] }],
    },
    {
      id: "occ-8",
      tableId: "tb8",
      tableCode: "T8",
      hallId: "h1",
      status: "HELD",
      waiter: "Ali",
      guests: 4,
      openedAt: "2026-12-20T09:10:00Z",
      discountPercent: 0,
      totalAzn: 28,
      precheck: true,
      quick: false,
      lines: [{ id: "l-8", description: "Salata", qty: 2, unitPriceAzn: 8, notes: "", seatNo: 1, courseNumber: 1, kitchenStatus: "FIRED", menuItemPlu: "S2", modifiers: [] }],
    },
    {
      id: "occ-12",
      tableId: "tb12",
      tableCode: "T12",
      hallId: "h2",
      status: "OPEN",
      waiter: "Leyla",
      guests: 2,
      openedAt: "2026-12-20T10:20:00Z",
      discountPercent: 0,
      totalAzn: 17,
      precheck: false,
      quick: false,
      lines: [{ id: "l-12", description: "Şorba", qty: 1, unitPriceAzn: 5, notes: "", seatNo: 1, courseNumber: 1, kitchenStatus: "NEW", menuItemPlu: "S1", modifiers: [] }],
    },
  );
  paint();
}

if (new URLSearchParams(typeof window === "undefined" ? "" : window.location.search).get("scenario") === "kitchenDown") {
  jobs.push({
    clientPrintJobId: "kj-down",
    status: "ERROR",
    reprint: false,
    lastError: "kitchen_down",
    printerId: "kit1",
    documentType: "KITCHEN_TICKET",
    ticketId: "t-down",
  });
}

if (new URLSearchParams(typeof window === "undefined" ? "" : window.location.search).get("scenario") === "shiftNone") {
  shiftState = { ...shiftState, status: "NONE", shiftId: "", openedAt: "", openingCash: 0, expected: 0 };
}

if (new URLSearchParams(typeof window === "undefined" ? "" : window.location.search).get("scenario") === "tableConflict") {
  floor.conflicts.push({
    tableId: "tb1",
    localJson: "{\"ticket\":\"local\"}",
    remoteJson: "{\"code\":\"TABLE_CONFLICT\"}",
    clientOpId: "op-conflict",
  });
}
