import type { DesktopApi, FloorView, GuestHit, KdsLine, PaymentMethod, PrintJobView, ShiftView, Snapshot, Ticket, UpdateView } from "./types";

type GoService = {
  Snapshot: () => Promise<Snapshot>;
  ConnectOrg: (code: string) => Promise<void>;
  Login: (login: string, password: string) => Promise<void>;
  StaffPinLogin: (login: string, pin: string) => Promise<void>;
  EndShift: () => Promise<void>;
  BeginQuit: () => Promise<void>;
  SetLanguage: (lang: string) => Promise<void>;
  SetTechnicalMode: (on: boolean) => Promise<void>;
  SetManualServerURL: (url: string) => Promise<void>;
  PrintTestPage: (name: string, widthMm: number, codePage: string) => Promise<void>;
  RetryOutbox: () => Promise<void>;
  GetFloor: () => Promise<FloorView>;
  OpenTable: (tableId: string, guests: number) => Promise<string>;
  QuickCheck: () => Promise<string>;
  AddLine: (ticketId: string, plu: string, qty: number, portionPrice: number, modifiersJson: string, notes: string, seat: number, course: number) => Promise<void>;
  FireCourse: (ticketId: string, course: number) => Promise<void>;
  FireUnsentItems: (ticketId: string) => Promise<void>;
  SyncStaffSession: () => Promise<void>;
  VoidLine: (ticketId: string, lineId: string, reason: string) => Promise<void>;
  Discount: (ticketId: string, percent: number) => Promise<void>;
  MoveTable: (ticketId: string, tableId: string) => Promise<void>;
  MergeTables: (targetId: string, sourceId: string) => Promise<void>;
  BindLocalPrinter: (name: string, widthMm: number) => Promise<void>;
  PreviewPrecheck: (ticketId: string) => Promise<string>;
  PrintPrecheck: (ticketId: string, printerName: string, reprint: boolean) => Promise<PrintJobView>;
  ListPrintJobs: () => Promise<PrintJobView[]>;
  ListStaff: () => Promise<{ id: string; staffCode: string; fullName: string; pinRole: string; hasAccessCard?: boolean; accessCardLast4?: string | null }[]>;
  SwitchWaiterPIN: (login: string, pin: string) => Promise<void>;
  SwitchWaiterCard: (card: string) => Promise<void>;
  BindStaffCard: (staffId: string, card: string) => Promise<void>;
  RevokeStaffCard: (staffId: string) => Promise<void>;
  UnlockManagerPIN: (login: string, pin: string) => Promise<void>;
  ListPaymentMethods: () => Promise<PaymentMethod[]>;
  PrepareCard: (amount: number) => Promise<string>;
  PayAndClose: (ticketId: string, linesJson: string) => Promise<PrintJobView>;
  PreviewReceipt: (ticketId: string) => Promise<string>;
  DeferToHub: (ticketId: string) => Promise<void>;
  SearchInHouse: (query: string) => Promise<GuestHit[]>;
  RoomCharge: (ticketId: string, reservationId: string, roomNumber: string, guestName: string, signaturePng: string, paper: boolean) => Promise<void>;
  ListClosedChecks: () => Promise<Ticket[]>;
  ChangeTender: (ticketId: string, paymentsJson: string, pin: string, reason: string) => Promise<void>;
  TransferPaidToRoom: (ticketId: string, reservationId: string, roomNumber: string, pin: string, reason: string) => Promise<void>;
  RefundClosed: (ticketId: string, paymentId: string, refundMethod: string, pin: string, reason: string) => Promise<PrintJobView>;
  RetryFiscal: (ticketId: string, pin: string) => Promise<void>;
  ReprintKitchen: (ticketId: string) => Promise<void>;
  RetryPrintJob: (jobId: string) => Promise<PrintJobView>;
  RedirectPrintJob: (jobId: string, printerId: string) => Promise<void>;
  SendPrintJobToKds: (jobId: string) => Promise<void>;
  ListKds: () => Promise<KdsLine[]>;
  BumpKds: (lineId: string, status: string) => Promise<void>;
  ListWindowsPrinters: () => Promise<string[]>;
  GetShift: () => Promise<ShiftView>;
  OpenCashShift: (openingCash: number) => Promise<void>;
  CashMove: (kind: string, amount: number, note: string) => Promise<void>;
  CloseCashShift: (countedCash: number) => Promise<PrintJobView>;
  PrintXReport: (reprint: boolean) => Promise<PrintJobView>;
  SaveDayClose: (witnessesJson: string, reprint: boolean) => Promise<PrintJobView>;
  SaveCardSettlement: (terminalTotal: number, count: number, slipJson: string) => Promise<void>;
  CheckForUpdates: () => Promise<UpdateView>;
  ApplyUpdate: () => Promise<void>;
};

/**
 * Wails v3 uses generated `Call.ByID` bindings (`wails3 generate bindings` on Windows).
 * Until those are checked in, the webview still exposes the Go service on `globalThis`.
 */
function service(): GoService {
  const wailsV3 = (globalThis as { wails?: { Service?: GoService } }).wails?.Service;
  if (wailsV3) return wailsV3;
  const legacy = (globalThis as { go?: { main?: { Service?: GoService } } }).go?.main?.Service;
  if (legacy) return legacy;
  throw new Error("bindings_missing");
}

export const api: DesktopApi = {
  getSnapshot: () => service().Snapshot(),
  connectOrg: (code) => service().ConnectOrg(code),
  login: (login, password) => service().Login(login, password),
  staffPinLogin: (login, pin) => service().StaffPinLogin(login, pin),
  endShift: () => service().EndShift(),
  beginQuit: () => service().BeginQuit(),
  setLanguage: (lang) => service().SetLanguage(lang),
  setTechnicalMode: (on) => service().SetTechnicalMode(on),
  setManualServerURL: (url) => service().SetManualServerURL(url),
  printTestPage: (name, widthMm, codePage) => service().PrintTestPage(name, widthMm, codePage),
  retryOutbox: () => service().RetryOutbox(),
  getFloor: () => service().GetFloor(),
  openTable: (tableId, guests) => service().OpenTable(tableId, guests),
  quickCheck: () => service().QuickCheck(),
  addLine: (ticketId, plu, qty, portionPrice, modifiersJson, notes, seat, course) =>
    service().AddLine(ticketId, plu, qty, portionPrice, modifiersJson, notes, seat, course),
  fireCourse: (ticketId, course) => service().FireCourse(ticketId, course),
  fireUnsentItems: (ticketId) => service().FireUnsentItems(ticketId),
  syncStaffSession: () => service().SyncStaffSession(),
  voidLine: (ticketId, lineId, reason) => service().VoidLine(ticketId, lineId, reason),
  discount: (ticketId, percent) => service().Discount(ticketId, percent),
  moveTable: (ticketId, tableId) => service().MoveTable(ticketId, tableId),
  mergeTables: (targetId, sourceId) => service().MergeTables(targetId, sourceId),
  bindLocalPrinter: (name, widthMm) => service().BindLocalPrinter(name, widthMm),
  previewPrecheck: (ticketId) => service().PreviewPrecheck(ticketId),
  printPrecheck: (ticketId, printerName, reprint) => service().PrintPrecheck(ticketId, printerName, reprint),
  listPrintJobs: () => service().ListPrintJobs(),
  listStaff: () => service().ListStaff(),
  switchWaiterPin: (login, pin) => service().SwitchWaiterPIN(login, pin),
  switchWaiterCard: (card) => service().SwitchWaiterCard(card),
  bindStaffCard: (staffId, card) => service().BindStaffCard(staffId, card),
  revokeStaffCard: (staffId) => service().RevokeStaffCard(staffId),
  unlockManagerPin: (login, pin) => service().UnlockManagerPIN(login, pin),
  listPaymentMethods: () => service().ListPaymentMethods(),
  prepareCard: (amount) => service().PrepareCard(amount),
  payAndClose: (ticketId, linesJson) => service().PayAndClose(ticketId, linesJson),
  previewReceipt: (ticketId) => service().PreviewReceipt(ticketId),
  deferToHub: (ticketId) => service().DeferToHub(ticketId),
  searchInHouse: (query) => service().SearchInHouse(query),
  roomCharge: (ticketId, reservationId, roomNumber, guestName, signaturePng, paper) =>
    service().RoomCharge(ticketId, reservationId, roomNumber, guestName, signaturePng, paper),
  listClosedChecks: () => service().ListClosedChecks(),
  changeTender: (ticketId, paymentsJson, pin, reason) => service().ChangeTender(ticketId, paymentsJson, pin, reason),
  transferPaidToRoom: (ticketId, reservationId, roomNumber, pin, reason) =>
    service().TransferPaidToRoom(ticketId, reservationId, roomNumber, pin, reason),
  refundClosed: (ticketId, paymentId, refundMethod, pin, reason) =>
    service().RefundClosed(ticketId, paymentId, refundMethod, pin, reason),
  retryFiscal: (ticketId, pin) => service().RetryFiscal(ticketId, pin),
  reprintKitchen: (ticketId) => service().ReprintKitchen(ticketId),
  retryPrintJob: (jobId) => service().RetryPrintJob(jobId),
  redirectPrintJob: (jobId, printerId) => service().RedirectPrintJob(jobId, printerId),
  sendPrintJobToKds: (jobId) => service().SendPrintJobToKds(jobId),
  listKds: () => service().ListKds(),
  bumpKds: (lineId, status) => service().BumpKds(lineId, status),
  listWindowsPrinters: () => service().ListWindowsPrinters(),
  getShift: () => service().GetShift(),
  openCashShift: (openingCash) => service().OpenCashShift(openingCash),
  cashMove: (kind, amount, note) => service().CashMove(kind, amount, note),
  closeCashShift: (countedCash) => service().CloseCashShift(countedCash),
  printXReport: (reprint) => service().PrintXReport(reprint),
  saveDayClose: (witnessesJson, reprint) => service().SaveDayClose(witnessesJson, reprint),
  saveCardSettlement: (terminalTotal, count, slipJson) => service().SaveCardSettlement(terminalTotal, count, slipJson),
  checkForUpdates: () => service().CheckForUpdates(),
  applyUpdate: () => service().ApplyUpdate(),
};
