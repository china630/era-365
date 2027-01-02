"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { fetchManagerRequests, fetchPendingManagerRequestCount } from "@/lib/api/manager-requests";
import {
  pendingLineIdsForTicket,
  type ManagerRequestRowLike,
} from "@/lib/new-mode/manager-approval-pending";
import { useLocale, useTranslations } from "next-intl";
import { ModalShell, SECONDARY_BUTTON_CLASS, showApiError, showSuccess } from "@era/satellite-kit/ui";
import { bakuTimeLabel } from "@era/satellite-kit/time";
import { Info, RefreshCw } from "lucide-react";
import NewModeHeader from "@/components/new-mode/NewModeHeader";
import { ManagerApprovalProvider } from "@/components/new-mode/ManagerApprovalProvider";
import {
  DiscountModal,
  fetchOpenTickets,
  IkramZayiModal,
  MergeTablesModal,
  MoveLinesModal,
  MoveTableModal,
  OpenTicketsModal,
  VoidTicketModal,
  type OpenTicketRow,
} from "@/components/new-mode/NewModeOpsModals";
import NewModeLineRow from "@/components/new-mode/NewModeLineRow";
import { openPrecheckBrowserPrint } from "@/lib/new-mode/precheck-print";
import { parsePayFiscalUi, type PayFiscalUiState } from "@/lib/new-mode/pay-fiscal-ui";
import {
  ticketNothingToPay,
  ticketTotalAznFromTicket,
} from "@/lib/ticket-total-display";
import type { UnsentChoice, UnsentFlowVariant } from "@/lib/new-mode/unsent-prompt";
import { filterDishesForQuery, type DishSearchRow } from "@/lib/new-mode/dish-search";
import { unsentKitchenLineCount } from "@/lib/new-mode/unsent-kitchen-lines";
import { proceedAfterUnsentChoice } from "@/lib/new-mode/unsent-leave-flow";
import UnsentChoiceModal from "@/components/new-mode/UnsentChoiceModal";
import ManagerPinModal from "@/components/new-mode/ManagerPinModal";
import NewModeGuestSearchModal from "@/components/new-mode/NewModeGuestSearchModal";
import NewModePublicMenuModal from "@/components/new-mode/NewModePublicMenuModal";
import { retryTicketFiscal } from "@/lib/api/tickets";
import ModifierPickerModal, {
  type PickedModifier,
  type PickedPortion,
} from "@/components/ModifierPickerModal";
import TicketPaymentsPanel from "@/components/TicketPaymentsPanel";
import { fireTicketCourse } from "@/lib/api/tickets";
import { fnbCan } from "@/lib/auth/permission-check";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { MODAL_INPUT_CLASS } from "@/lib/design-system";
import { elektraTableTone, elapsedMinutes } from "@/lib/elektra-table-status";
import { shiftGateErrorMessage } from "@/lib/shift-gate-errors";
import { DishPhoto } from "./DishPhoto";

type Table = {
  id: string;
  code: string;
  name: string;
  status: string;
  hall?: { id: string; name: string } | null;
  currentTicketId?: string | null;
  openTotalAzn?: number | null;
  openedAt?: string | null;
  waiterLabel?: string | null;
  covers?: number | null;
  ticketStatus?: string | null;
  dayNo?: number | null;
  precheck?: boolean | null;
};

type MenuItem = {
  id: string;
  plu: string;
  name: string;
  priceAzn: string | number;
  imageUrl?: string | null;
  categoryId?: string;
  isFavorite?: boolean;
  favoriteRank?: number | null;
};

type MenuCategory = { id: string; name: string; outletId?: string; items: MenuItem[] };

type TicketLine = {
  id: string;
  description: string;
  qty: number;
  unitPriceAzn: string | number;
  menuItemId?: string | null;
  kitchenStatus?: string;
  lineOp?: string;
  notes?: string | null;
  seatNo?: number | null;
  courseNumber?: number | null;
};

type TicketView = {
  id: string;
  dayNo?: number | null;
  totalAzn?: string | number;
  discountPercent?: string | number | null;
  discountAzn?: string | number | null;
  serviceAzn?: string | number | null;
  covers?: number | null;
  openedAt?: string | null;
  waiterLabel?: string | null;
  table?: { code?: string; name?: string | null } | null;
  outletId?: string;
  outlet?: { id: string; code: string; name?: string | null } | null;
  lines?: TicketLine[];
  status?: string;
};

const TONE_CLASS: Record<string, string> = {
  free: "border-[#D5DADF] bg-white text-[#2C3E50]",
  order: "border-[#2980B9] bg-[#2980B9] text-white",
  precheck: "border-[#D68910] bg-[#D68910] text-white",
  awaiting: "border-[#1E8449] bg-[#1E8449] text-white",
  reserved: "border-[#7F8C8D] bg-[#7F8C8D] text-white",
};

export default function ElektraPos() {
  const t = useTranslations("elektra");
  const tOps = useTranslations("newMode.ops");
  const tPay = useTranslations("newMode.pay");
  const tUnsent = useTranslations("newMode.unsent");
  const tHall = useTranslations("newMode.hall");
  const tTables = useTranslations("admin.tables");
  const tOutlet = useTranslations("selectOutlet");
  const floor = useTranslations("floor");
  const tc = useTranslations("common");
  const locale = useLocale();
  const [screen, setScreen] = useState<"hall" | "order">("hall");
  const [tables, setTables] = useState<Table[]>([]);
  const [readyByTicket, setReadyByTicket] = useState<Map<string, number>>(() => new Map());
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [soldOut, setSoldOut] = useState<Set<string>>(new Set());
  const [outletName, setOutletName] = useState("");
  const [outletId, setOutletId] = useState<string | null>(null);
  const [guestSearchOpen, setGuestSearchOpen] = useState(false);
  const [publicMenuOpen, setPublicMenuOpen] = useState(false);
  const [selectedOutletId, setSelectedOutletId] = useState("");
  const [selectedOutletCode, setSelectedOutletCode] = useState("");
  const [staffName, setStaffName] = useState("");
  const [pinSession, setPinSession] = useState(false);
  const [canManageTables, setCanManageTables] = useState(false);
  const [canPay, setCanPay] = useState(true);
  const [canVoid, setCanVoid] = useState(false);
  const [canMove, setCanMove] = useState(false);
  const [canTransferOutlets, setCanTransferOutlets] = useState(false);
  const [canDiscount, setCanDiscount] = useState(false);
  const [canIkram, setCanIkram] = useState(false);
  const [fiscalRoute, setFiscalRoute] = useState<string | null>(null);
  const [lineReasons, setLineReasons] = useState<
    Array<{ id: string; kind: string; labelAz: string; labelRu: string; labelEn: string }>
  >([]);
  const [mayCloseShift, setMayCloseShift] = useState(false);
  const [maySales, setMaySales] = useState(false);
  const [me, setMe] = useState<{
    role?: string;
    permissions?: string[];
    pin?: boolean;
  } | null>(null);
  const [hotelMode, setHotelMode] = useState(false);
  const [pendingManagerCount, setPendingManagerCount] = useState(0);
  const [pendingManagerRows, setPendingManagerRows] = useState<ManagerRequestRowLike[]>([]);
  const [scope, setScope] = useState<"all" | "mine" | "open">("all");
  const [hallTicketScope, setHallTicketScope] = useState<"all" | "mine">("mine");
  const [online, setOnline] = useState(true);
  const [hallId, setHallId] = useState("");
  const [query, setQuery] = useState("");
  const [dense, setDense] = useState(true);
  const [photosOn, setPhotosOn] = useState(true);
  const [guestPick, setGuestPick] = useState<Table | null>(null);
  const [coversEdit, setCoversEdit] = useState(false);
  const [customGuests, setCustomGuests] = useState("9");
  const [ticket, setTicket] = useState<TicketView | null>(null);
  const [caption, setCaption] = useState("");
  const [hallName, setHallName] = useState("");
  const [menuQuery, setMenuQuery] = useState("");
  const [categoryId, setCategoryId] = useState("all");
  const [guestFilter, setGuestFilter] = useState(0);
  const [course, setCourse] = useState(1);
  const [paying, setPaying] = useState(false);
  const [modifierDish, setModifierDish] = useState<MenuItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [addingTable, setAddingTable] = useState(false);
  const [newTableName, setNewTableName] = useState("");
  const [newTableDraft, setNewTableDraft] = useState(false);
  const [renameTableId, setRenameTableId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [editTables, setEditTables] = useState(false);
  const [openTickets, setOpenTickets] = useState<OpenTicketRow[]>([]);
  const [openTicketsOpen, setOpenTicketsOpen] = useState(false);
  const [moveOpen, setMoveOpen] = useState(false);
  const [moveTicketId, setMoveTicketId] = useState<string | null>(null);
  const [voidTicketId, setVoidTicketId] = useState<string | null>(null);
  const [discountTicketId, setDiscountTicketId] = useState<string | null>(null);
  const [mergeOpen, setMergeOpen] = useState(false);
  const [mergeSourceId, setMergeSourceId] = useState("");
  const [voidOpen, setVoidOpen] = useState(false);
  const [discountOpen, setDiscountOpen] = useState(false);
  const [discountPctInput, setDiscountPctInput] = useState("0");
  const [opsBusy, setOpsBusy] = useState(false);
  const [pendingAfterPick, setPendingAfterPick] = useState<{
    type: string;
    dish?: DishSearchRow;
  } | null>(null);
  const [moveLinesOpen, setMoveLinesOpen] = useState(false);
  const [ikramOpen, setIkramOpen] = useState(false);
  const [cashPayOpen, setCashPayOpen] = useState(false);
  const [cashReceived, setCashReceived] = useState("");
  const [payResult, setPayResult] = useState<{
    ticketId: string;
    dayNo?: number | null;
    amount: number;
    change: number | null;
    fiscal: PayFiscalUiState;
  } | null>(null);
  const [fiscalRetryPinOpen, setFiscalRetryPinOpen] = useState(false);
  const [cardConfirmOpen, setCardConfirmOpen] = useState(false);
  const [moveLinesPreselect, setMoveLinesPreselect] = useState<string[] | undefined>(undefined);
  const [tableCtx, setTableCtx] = useState<Table | null>(null);
  const [unsentUi, setUnsentUi] = useState<{ variant: UnsentFlowVariant; count: number } | null>(null);
  const unsentResolver = useRef<((choice: UnsentChoice) => void) | null>(null);
  const pr2Blocked = !online;

  const reloadMenuForOutlet = useCallback(async (outletId: string, code: string) => {
    const [menuRes, soldRes] = await Promise.all([
      fetch(`/api/menu?outletCode=${encodeURIComponent(code)}`),
      fetch(`/api/menu/sold-out?outletId=${encodeURIComponent(outletId)}`),
    ]);
    const menuData = await menuRes.json().catch(() => []);
    const soldData = await soldRes.json().catch(() => ({ soldOut: [] }));
    const cats: MenuCategory[] = Array.isArray(menuData)
      ? menuData.filter(
          (cat: MenuCategory) => cat.outletId != null && cat.outletId === outletId,
        )
      : [];
    setCategories(cats);
    setSoldOut(
      new Set(
        (Array.isArray(soldData.soldOut) ? soldData.soldOut : []).map(
          (row: { menuItemId: string }) => row.menuItemId,
        ),
      ),
    );
  }, []);

  const load = useCallback(async (opts?: { silent?: boolean }) => {
    if (!opts?.silent) setLoading(true);
    try {
      const outletsRes = await fetch("/api/outlets");
      const outletsData = await outletsRes.json().catch(() => ({}));
      const selectedOutletId =
        typeof outletsData.selectedOutletId === "string" ? outletsData.selectedOutletId : "";
      const selectedOutlet = (outletsData.outlets ?? []).find(
        (row: { id: string; code?: string }) => row.id === selectedOutletId,
      ) as { id: string; code?: string; name?: string } | undefined;
      const outletCode = typeof selectedOutlet?.code === "string" ? selectedOutlet.code : "";
      const catalogUrl = selectedOutletId
        ? `/api/catalog/snapshot?outletId=${encodeURIComponent(selectedOutletId)}`
        : "/api/catalog/snapshot";

      const [tablesRes, meRes, editionRes, grantsRes, fiscalRes, catalogRes, notifRes] =
        await Promise.all([
        fetch("/api/tables"),
        fetch("/api/auth/me"),
        fetch("/api/edition"),
        fetch("/api/shifts/open"),
        fetch("/api/admin/fiscal-context"),
        fetch(catalogUrl),
        fetch("/api/waiter/notifications"),
      ]);
      const tablesData = await tablesRes.json().catch(() => []);
      const me = meRes.ok ? await meRes.json().catch(() => null) : null;
      const edition = editionRes.ok ? await editionRes.json().catch(() => null) : null;
      const grants = grantsRes.ok ? await grantsRes.json().catch(() => null) : null;
      setTables(Array.isArray(tablesData) ? tablesData : []);
      const notifData = notifRes.ok
        ? ((await notifRes.json().catch(() => null)) as {
            notifications?: Array<{ kind: string; ticketId?: string | null }>;
          } | null)
        : null;
      const readyMap = new Map<string, number>();
      for (const row of notifData?.notifications ?? []) {
        if (row.kind !== "LINE_READY" || !row.ticketId) continue;
        readyMap.set(row.ticketId, (readyMap.get(row.ticketId) ?? 0) + 1);
      }
      setReadyByTicket(readyMap);
      if (selectedOutletId && outletCode) {
        await reloadMenuForOutlet(selectedOutletId, outletCode);
      } else {
        setCategories([]);
        setSoldOut(new Set());
      }
      setMe(me);
      setCanPay(grantsRes.ok ? grants?.mayPay !== false : fnbCan(me, PERMISSIONS.TICKETS_PAY));
      setCanVoid(fnbCan(me, PERMISSIONS.TICKETS_VOID));
      setCanMove(fnbCan(me, PERMISSIONS.TICKETS_MOVE));
      setCanTransferOutlets(fnbCan(me, PERMISSIONS.TICKETS_TRANSFER_OUTLETS));
      setCanDiscount(fnbCan(me, PERMISSIONS.TICKETS_DISCOUNT));
      setCanIkram(fnbCan(me, PERMISSIONS.TICKETS_IKRAM));
      const fiscalCtx = fiscalRes.ok ? await fiscalRes.json().catch(() => null) : null;
      if (typeof fiscalCtx?.fiscalRoute === "string") setFiscalRoute(fiscalCtx.fiscalRoute);
      const catalog = catalogRes.ok ? await catalogRes.json().catch(() => null) : null;
      if (Array.isArray(catalog?.reasons)) setLineReasons(catalog.reasons);
      setMayCloseShift(grantsRes.ok && grants?.mayClose === true);
      setMaySales(grantsRes.ok && grants?.maySales === true);
      setOutletName(selectedOutlet?.name ?? "");
      setSelectedOutletId(selectedOutletId);
      setSelectedOutletCode(outletCode);
      setOutletId(selectedOutletId || null);
      setStaffName(typeof me?.fullName === "string" ? me.fullName : "");
      setPinSession(me?.pin === true);
      setCanManageTables(fnbCan(me, PERMISSIONS.TABLES_MANAGE));
      setHotelMode(edition?.hotelMode === true);
    } catch (err) {
      showApiError(err instanceof Error ? { error: err.message } : {}, tc("failed"));
    } finally {
      setLoading(false);
    }
  }, [reloadMenuForOutlet, tc]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const sync = () => setOnline(typeof navigator !== "undefined" ? navigator.onLine : true);
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);

  function promptUnsent(variant: UnsentFlowVariant, count: number): Promise<UnsentChoice> {
    if (count <= 0) return Promise.resolve("skip");
    return new Promise((resolve) => {
      unsentResolver.current = resolve;
      setUnsentUi({ variant, count });
    });
  }

  function resolveUnsent(choice: UnsentChoice) {
    setUnsentUi(null);
    unsentResolver.current?.(choice);
    unsentResolver.current = null;
  }

  async function fireUnsentKitchen(): Promise<boolean> {
    if (!ticket?.id) return false;
    try {
      await fireTicketCourse(ticket.id, course);
      const res = await fetch(`/api/tickets/${ticket.id}`);
      const data = await res.json().catch(() => null);
      if (data) setTicket(data);
      return true;
    } catch {
      showApiError({}, tc("failed"));
      return false;
    }
  }

  useEffect(() => {
    if (!moveLinesOpen && !ikramOpen && !mergeOpen) return;
    void fetchOpenTickets().then(setOpenTickets);
  }, [moveLinesOpen, ikramOpen, mergeOpen]);

  useEffect(() => {
    if (screen !== "hall") return;
    const id = window.setInterval(() => void load({ silent: true }), 10_000);
    return () => window.clearInterval(id);
  }, [load, screen]);

  const halls = useMemo(() => {
    const map = new Map<string, string>();
    for (const table of tables) {
      if (table.hall?.id) map.set(table.hall.id, table.hall.name);
    }
    return [...map.entries()].map(([id, name]) => ({ id, name }));
  }, [tables]);

  const visibleTables = tables.filter((table) => {
    if (hallId && table.hall?.id !== hallId) return false;
    const occupied = Boolean(table.currentTicketId) || table.status === "OCCUPIED";
    if (scope === "open" && !occupied) return false;
    if (scope === "mine" && occupied && table.waiterLabel && staffName && table.waiterLabel !== staffName) {
      return false;
    }
    if (scope === "open" && hallTicketScope === "mine" && occupied && table.waiterLabel && staffName && table.waiterLabel !== staffName) {
      return false;
    }
    const needle = query.trim().toLowerCase();
    if (!needle) return true;
    return `${table.code} ${table.name} ${table.dayNo ?? ""}`.toLowerCase().includes(needle);
  });

  const openTables = tables.filter((table) => table.currentTicketId || table.status === "OCCUPIED");
  const openTotal = openTables.reduce((sum, table) => sum + (Number(table.openTotalAzn) || 0), 0);

  function apiFailed(data: { error?: string; code?: string } | null) {
    const shiftMsg = shiftGateErrorMessage(data, mayCloseShift, floor);
    if (shiftMsg) {
      showApiError({ error: shiftMsg });
      if (data?.code === "SHIFT_STALE" && mayCloseShift) {
        window.dispatchEvent(new Event("era-fnb-open-z-report"));
      }
      return;
    }
    showApiError(data ?? {}, tc("failed"));
  }

  async function openTicket(body: Record<string, unknown>, nextCaption: string, nextHall: string) {
    if (!selectedOutletCode) {
      showApiError({ error: tOutlet("empty") }, tc("failed"));
      return;
    }
    const res = await fetch("/api/tickets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ outletCode: selectedOutletCode, ...body }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      apiFailed(data);
      return;
    }
    setTicket(data);
    setCaption(nextCaption);
    setHallName(nextHall);
    setGuestFilter(0);
    setPaying(false);
    setScreen("order");
    window.dispatchEvent(new Event("era-fnb-shift-refresh"));
    const ticketOutletId = (data as TicketView).outletId ?? (data as TicketView).outlet?.id;
    const ticketOutletCode = (data as TicketView).outlet?.code;
    if (ticketOutletId && ticketOutletCode) {
      await reloadMenuForOutlet(ticketOutletId, ticketOutletCode);
    }
    const tablesRes = await fetch("/api/tables");
    const tablesData = await tablesRes.json().catch(() => []);
    if (Array.isArray(tablesData)) setTables(tablesData);
  }

  async function focusTicket(id: string, nextCaption: string, nextHall: string): Promise<TicketView | null> {
    const res = await fetch(`/api/tickets/${id}`);
    const data = await res.json().catch(() => null);
    if (!res.ok || !data) {
      apiFailed(data);
      return null;
    }
    const view = data as TicketView;
    setTicket(view);
    setCaption(nextCaption);
    setHallName(nextHall);
    setGuestFilter(0);
    setPaying(false);
    setScreen("order");
    const ticketOutletId = view.outletId ?? view.outlet?.id;
    const ticketOutletCode = view.outlet?.code;
    if (ticketOutletId && ticketOutletCode) {
      await reloadMenuForOutlet(ticketOutletId, ticketOutletCode);
    }
    return view;
  }

  async function persistCovers(next: number) {
    if (!ticket?.id) return;
    const res = await fetch(`/api/tickets/${ticket.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ covers: next }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      apiFailed(data);
      return;
    }
    setTicket(data as TicketView);
  }

  async function printPrecheck() {
    if (!ticket?.id || pr2Blocked) return;
    const preLive = (ticket.lines ?? []).filter((line) => line.kitchenStatus !== "VOID");
    const preNew = preLive.filter((line) => !line.kitchenStatus || line.kitchenStatus === "NEW");
    if (preLive.length === 0) {
      showApiError({ error: tPay("precheckEmpty") });
      return;
    }
    const choice = await promptUnsent("precheck", preNew.length);
    if (!(await proceedAfterUnsentChoice(choice, () => fireUnsentKitchen()))) return;
    setOpsBusy(true);
    try {
      const res = await fetch(`/api/tickets/${ticket.id}/precheck`, { method: "POST" });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        apiFailed(data);
        return;
      }
      showSuccess(t("precheckDone"));
      openPrecheckBrowserPrint(ticket.id, data);
      if (screen === "hall") await load();
    } finally {
      setOpsBusy(false);
    }
  }

  async function startTable(table: Table, covers: number) {
    setGuestPick(null);
    if (table.currentTicketId) {
      await focusTicket(table.currentTicketId, table.code, table.hall?.name ?? "");
      return;
    }
    await openTicket(
      { tableId: table.id, serviceChannel: "DINE_IN", covers },
      table.code,
      table.hall?.name ?? "",
    );
  }

  async function addDish(
    item: MenuItem,
    modifiers?: PickedModifier[],
    portion?: PickedPortion | null,
    ticketOverride?: TicketView | null,
  ) {
    const active = ticketOverride ?? ticket;
    if (!active?.id) return;
    if (soldOut.has(item.id)) {
      showApiError({ error: floor("soldOut") });
      return;
    }
    if (modifiers === undefined) {
      try {
        const [modRes, porRes] = await Promise.all([
          fetch(`/api/menu/items/${item.id}/modifier-groups`),
          fetch(`/api/menu/items/${item.id}/portions`),
        ]);
        const groups = await modRes.json().catch(() => null);
        const portions = await porRes.json().catch(() => null);
        if ((groups?.groups ?? []).length > 0 || (portions?.portions ?? []).length > 0) {
          setModifierDish(item);
          return;
        }
      } catch {
        /* add without modifiers */
      }
    }
    const existing = (active.lines ?? []).find(
      (line) =>
        line.kitchenStatus !== "VOID" &&
        (line.menuItemId === item.id || line.description === item.name) &&
        (!guestFilter || line.seatNo === guestFilter),
    );
    if (existing && !modifiers?.length && !portion) {
      await changeQty(existing, existing.qty + 1);
      return;
    }
    const res = await fetch(`/api/tickets/${active.id}/lines`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        description: portion ? `${item.name} (${portion.name})` : item.name,
        qty: 1,
        unitPriceAzn: Number(portion?.priceAzn ?? item.priceAzn),
        menuItemPlu: item.plu,
        seatNo: guestFilter || 1,
        courseNumber: course,
        ...(modifiers?.length ? { modifiers } : {}),
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      apiFailed(data);
      return;
    }
    setTicket({ ...data, id: active.id });
  }

  async function changeQty(line: TicketLine, qty: number) {
    if (!ticket?.id) return;
    const res = await fetch(`/api/tickets/${ticket.id}/lines/${line.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ qty }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      apiFailed(data);
      return;
    }
    setTicket({ ...data, id: ticket.id });
  }

  async function sendKitchen() {
    if (!ticket?.id) return;
    try {
      await fireTicketCourse(ticket.id, course);
      showSuccess(floor("marshOk"));
      const res = await fetch(`/api/tickets/${ticket.id}`);
      const data = await res.json().catch(() => null);
      if (data) setTicket(data);
      setScreen("hall");
      setTicket(null);
      await load();
    } catch {
      showApiError({}, tc("failed"));
    }
  }

  async function pay(method: string, cashTendered?: number) {
    if (!ticket?.id || !canPay || pr2Blocked) return;
    const lines = (ticket.lines ?? []).filter((line) => line.kitchenStatus !== "VOID");
    const unsent = lines.filter((line) => !line.kitchenStatus || line.kitchenStatus === "NEW");
    const subtotal = lines.reduce((sum, line) => sum + line.qty * Number(line.unitPriceAzn), 0);
    const discountPct = Number(ticket.discountPercent) || 0;
    const totalDue = ticketTotalAznFromTicket(
      ticket.totalAzn,
      Math.max(0, subtotal - Math.round(subtotal * discountPct) / 100),
    );
    if (ticketNothingToPay(totalDue)) return;
    const choice = await promptUnsent("pay", unsent.length);
    if (!(await proceedAfterUnsentChoice(choice, () => fireUnsentKitchen()))) return;
    setOpsBusy(true);
    try {
      const res = await fetch(`/api/tickets/${ticket.id}/pay`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          method,
          ...(method === "CASH"
            ? { cashTendered: cashTendered ?? totalDue }
            : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        apiFailed(data);
        return;
      }
      const tendered = method === "CASH" ? (cashTendered ?? totalDue) : totalDue;
      setPayResult({
        ticketId: ticket.id,
        dayNo: ticket.dayNo,
        amount: totalDue,
        change: method === "CASH" ? Math.max(0, tendered - totalDue) : null,
        fiscal: parsePayFiscalUi(data),
      });
      window.dispatchEvent(new Event("era-fnb-shift-refresh"));
    } finally {
      setOpsBusy(false);
    }
  }

  async function addTable() {
    if (addingTable) return;
    const name = newTableName.trim();
    if (!name) {
      showApiError({ error: t("tableNameRequired") });
      return;
    }
    setAddingTable(true);
    try {
      const res = await fetch("/api/tables", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ seats: 4, name, ...(hallId ? { hallId } : {}) }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data?.code === "TABLE_DUPLICATE") {
          showApiError(
            { error: tTables("tableDuplicate", { code: String(data.tableCode ?? "") }) },
            tc("failed"),
          );
        } else {
          apiFailed(data);
        }
        return;
      }
      setNewTableName("");
      setNewTableDraft(false);
      await load();
    } finally {
      setAddingTable(false);
    }
  }

  async function saveTableRename(tableId: string) {
    const name = renameValue.trim();
    const res = await fetch(`/api/tables/${tableId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      apiFailed(data);
      return;
    }
    setRenameTableId(null);
    await load();
  }

  async function pickTicketForHallOp(type: string, dish?: DishSearchRow): Promise<string | null> {
    if (ticket?.id && screen === "order") return ticket.id;
    const rows = await fetchOpenTickets();
    if (rows.length === 0) {
      showApiError({ error: tOps("noOpenTickets") });
      return null;
    }
    setPendingAfterPick({ type, dish });
    setOpenTickets(rows);
    setOpenTicketsOpen(true);
    return null;
  }

  async function confirmUnsentLeaveFlow(): Promise<boolean> {
    if (screen !== "order" || !ticket) return true;
    const unsent = unsentKitchenLineCount(ticket.lines);
    if (unsent === 0) return true;
    const choice = await promptUnsent("leave", unsent);
    return proceedAfterUnsentChoice(choice, () => fireUnsentKitchen());
  }

  async function beforePinOutletSwitch(): Promise<boolean> {
    return confirmUnsentLeaveFlow();
  }

  async function navigateFromNewMode(href: string) {
    if (!(await confirmUnsentLeaveFlow())) return;
    window.location.href = href;
  }

  async function leaveOrderScreen() {
    const lines = (ticket?.lines ?? []).filter((line) => line.kitchenStatus !== "VOID");
    if (!(await confirmUnsentLeaveFlow())) return;
    if (lines.length === 0) {
      await fetch("/api/tickets/void-empty", { method: "POST" }).catch(() => null);
    }
    setPaying(false);
    setScreen("hall");
    setTicket(null);
    await load();
  }

  async function handleMenuAction(action: import("@/components/new-mode/NewModeOverflowMenu").NewModeMenuAction) {
    switch (action) {
      case "managerRequests":
        void navigateFromNewMode("/manager-requests");
        break;
      case "openTickets": {
        const rows = await fetchOpenTickets();
        setOpenTickets(rows);
        setOpenTicketsOpen(true);
        break;
      }
      case "closedTickets":
        void navigateFromNewMode("/sales?closed=1");
        break;
      case "periodChecks":
        void navigateFromNewMode("/checks/period");
        break;
      case "dashboard":
        void navigateFromNewMode("/dashboard/period");
        break;
      case "unprintedOrders":
        void navigateFromNewMode("/print-queue?tab=unprinted");
        break;
      case "hotelGuests":
        setGuestSearchOpen(true);
        break;
      case "publicMenu":
        setPublicMenuOpen(true);
        break;
      case "kitchenDelivery":
        void navigateFromNewMode("/admin/settings#kitchen-delivery");
        break;
      case "garson":
        void navigateFromNewMode("/garson");
        break;
      case "kds":
        void navigateFromNewMode("/kds");
        break;
      case "printQueue":
        void navigateFromNewMode("/print-queue");
        break;
      case "moveTable": {
        const id = (await pickTicketForHallOp("moveTable")) ?? (screen === "order" ? ticket?.id : null);
        if (id) {
          setMoveTicketId(id);
          setMoveOpen(true);
        }
        break;
      }
      case "mergeTables": {
        const id = ticket?.id ?? (await pickTicketForHallOp("mergeTables"));
        if (!id) break;
        setMergeOpen(true);
        setOpenTickets(await fetchOpenTickets());
        setTicket((prev) => prev ?? ({ id } as TicketView));
        break;
      }
      case "voidTicket": {
        const id = (await pickTicketForHallOp("voidTicket")) ?? (screen === "order" ? ticket?.id : null);
        if (id) {
          setVoidTicketId(id);
          setVoidOpen(true);
        }
        break;
      }
      case "discount": {
        const id = (await pickTicketForHallOp("discount")) ?? (screen === "order" ? ticket?.id : null);
        if (id) {
          setDiscountTicketId(id);
          setDiscountOpen(true);
        }
        break;
      }
      case "precheck":
        void printPrecheck();
        break;
      case "cashPanel":
        window.dispatchEvent(new Event("era-fnb-open-cash-panel"));
        break;
      case "refresh":
        await load();
        window.dispatchEvent(new Event("era-fnb-shift-refresh"));
        break;
      case "switchStaff":
        window.dispatchEvent(new Event("era-fnb-staff-switch"));
        window.location.href = "/pin";
        break;
      case "logout":
        void fetch("/api/auth/logout", { method: "POST" }).finally(() => {
          window.location.href = me?.pin ? "/pin" : "/login";
        });
        break;
      case "directoriesMenu":
        window.location.href = "/admin/menu";
        break;
      case "directoriesTables":
        window.location.href = "/admin/tables";
        break;
      case "directoriesRoster":
        window.location.href = "/admin/roster";
        break;
      case "directoriesAccess":
        window.location.href = "/admin/access";
        break;
      case "printers":
        window.location.href = "/admin/desktop-devices";
        break;
      case "settings":
        window.location.href = "/admin/settings";
        break;
      case "ikramZayi": {
        if (pr2Blocked) return;
        const id = await pickTicketForHallOp("ikramZayi");
        if (!id) break;
        if (ticket?.id !== id) {
          await focusTicket(id, "—", "");
        }
        setIkramOpen(true);
        break;
      }
      case "moveLines": {
        if (pr2Blocked) return;
        const id = await pickTicketForHallOp("moveLines");
        if (!id) break;
        if (ticket?.id !== id) {
          await focusTicket(id, "—", "");
        }
        setMoveLinesPreselect(undefined);
        setMoveLinesOpen(true);
        break;
      }
      default:
        break;
    }
  }

  const liveLines = (ticket?.lines ?? []).filter((line) => line.kitchenStatus !== "VOID");
  const sentLines = liveLines.filter((line) => line.kitchenStatus && line.kitchenStatus !== "NEW");
  const newLines = liveLines.filter((line) => !line.kitchenStatus || line.kitchenStatus === "NEW");
  const qtyByItem = new Map<string, number>();
  for (const line of liveLines) {
    const key = line.menuItemId || line.description;
    qtyByItem.set(key, (qtyByItem.get(key) ?? 0) + line.qty);
  }
  const favoriteItems = categories
    .flatMap((cat) => cat.items.map((item) => ({ ...item, categoryName: cat.name })))
    .filter((item) => item.isFavorite)
    .sort((a, b) => (a.favoriteRank ?? 0) - (b.favoriteRank ?? 0));
  const showFast = favoriteItems.length > 0;

  const dishes = (
    categoryId === "fast"
      ? favoriteItems
      : categories.flatMap((cat) => {
          if (categoryId !== "all" && cat.id !== categoryId) return [];
          return cat.items.map((item) => ({ ...item, categoryName: cat.name }));
        })
  );
  const dishRowsForFilter = dishes.map((item) => ({
    id: item.id,
    plu: item.plu,
    name: item.name,
    priceAzn: item.priceAzn,
    categoryName: item.categoryName ?? "",
  }));
  const filteredDishes = filterDishesForQuery(dishRowsForFilter, menuQuery);
  const dishIdSet = new Set(filteredDishes.map((d) => d.id));
  const visibleDishes = dishes.filter((item) => dishIdSet.has(item.id));

  const dishSearchCatalog: DishSearchRow[] = categories.flatMap((cat) =>
    cat.items.map((item) => ({
      id: item.id,
      plu: item.plu,
      name: item.name,
      priceAzn: item.priceAzn,
      categoryName: cat.name,
      soldOut: soldOut.has(item.id),
    })),
  );
  const covers = Math.max(1, Number(ticket?.covers) || 1);
  const subtotal = liveLines.reduce((sum, line) => sum + line.qty * Number(line.unitPriceAzn), 0);
  const discountPct = Number(ticket?.discountPercent) || 0;
  const storedDiscountAzn = Number(ticket?.discountAzn) || 0;
  const discountAzn =
    storedDiscountAzn > 0 && discountPct <= 0
      ? Math.min(subtotal, storedDiscountAzn)
      : Math.round(subtotal * discountPct) / 100;
  const serviceAzn = Number(ticket?.serviceAzn) || 0;
  const grand = ticketTotalAznFromTicket(
    ticket?.totalAzn,
    Math.max(0, subtotal - discountAzn + serviceAzn),
  );
  const nothingToPay = ticketNothingToPay(grand);
  const freeTables = tables
    .filter((tbl) => !tbl.currentTicketId && tbl.status !== "OCCUPIED")
    .map((tbl) => ({ id: tbl.id, code: tbl.code, name: tbl.name }));

  const pendingTicketIds = useMemo(() => {
    const set = new Set<string>();
    for (const row of pendingManagerRows) {
      if (row.status === "PENDING") set.add(row.ticketId);
    }
    return set;
  }, [pendingManagerRows]);

  const pendingLineIds = useMemo(
    () => (ticket?.id ? pendingLineIdsForTicket(pendingManagerRows, ticket.id) : new Set<string>()),
    [pendingManagerRows, ticket?.id],
  );

  const refreshPendingManager = useCallback(async () => {
    try {
      const [countRes, listRes] = await Promise.all([
        fetchPendingManagerRequestCount(),
        fetchManagerRequests({ tab: "pending" }),
      ]);
      setPendingManagerCount(countRes.data.count ?? 0);
      setPendingManagerRows((listRes.data.requests as ManagerRequestRowLike[]) ?? []);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    void refreshPendingManager();
    const id = window.setInterval(() => void refreshPendingManager(), 15_000);
    return () => window.clearInterval(id);
  }, [refreshPendingManager]);

  const unsentLabels =
    unsentUi?.variant === "precheck"
      ? { send: tUnsent("precheckSend"), skip: tUnsent("precheckSkip"), cancel: tUnsent("cancel") }
      : unsentUi?.variant === "leave"
        ? { send: tUnsent("leaveSend"), skip: tUnsent("leaveSkip"), cancel: tUnsent("stay") }
        : { send: tUnsent("paySend"), skip: tUnsent("paySkip"), cancel: tUnsent("cancel") };

  return (
    <ManagerApprovalProvider>
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[#EBEDF0]">
      {pr2Blocked ? (
        <div className="shrink-0 bg-[#F9E79F] px-3 py-1.5 text-center text-xs font-semibold text-[#7D6608]">
          {tHall("offlineBar")}
        </div>
      ) : null}
      <NewModeHeader
        staffName={staffName}
        outletName={outletName}
        outletId={selectedOutletId || undefined}
        pinSession={pinSession}
        screen={screen}
        me={me}
        hotelMode={hotelMode}
        mayCloseShift={mayCloseShift}
        maySales={maySales}
        dishes={dishSearchCatalog}
        orderSearchQuery={menuQuery}
        newLinesCount={newLines.length}
        onBackHall={screen === "order" ? () => void leaveOrderScreen() : undefined}
        onOrderSearch={setMenuQuery}
        onDishPick={(dish) => {
          if (dish.soldOut) {
            showApiError({ error: floor("soldOut") });
            return;
          }
          if (screen === "order" && ticket) {
            const menuItem = categories.flatMap((c) => c.items).find((i) => i.id === dish.id);
            if (menuItem) void addDish(menuItem);
            return;
          }
          void (async () => {
            const rows = await fetchOpenTickets();
            if (rows.length === 0) {
              showApiError({ error: tOps("dishNoOpen") });
              return;
            }
            if (rows.length === 1) {
              const view = await focusTicket(rows[0].id, rows[0].table?.code ?? "—", "");
              const menuItem = categories.flatMap((c) => c.items).find((i) => i.id === dish.id);
              if (menuItem && view) void addDish(menuItem, undefined, undefined, view);
              return;
            }
            setPendingAfterPick({ type: "addDish", dish });
            setOpenTickets(rows);
            setOpenTicketsOpen(true);
          })();
        }}
        onSiparis={() => {
          if (screen === "hall") {
            void handleMenuAction("openTickets");
            return;
          }
          void sendKitchen();
        }}
        onMenuAction={(action) => void handleMenuAction(action)}
        onShiftRefresh={() => void load()}
        onBeforePinOutletSwitch={beforePinOutletSwitch}
        pendingManagerCount={pendingManagerCount}
        onNotificationNavigate={(href) => void navigateFromNewMode(href)}
      />

      {screen === "hall" ? (
        <>
          <div className="flex shrink-0 flex-col gap-2 border-b border-[#D5DADF] bg-white px-3 py-2">
            <div className="flex flex-wrap gap-1">
              {(["all", "mine", "open"] as const).map((key) => (
                <button
                  key={key}
                  type="button"
                  className={`h-9 rounded-full px-3 text-xs font-semibold ${
                    scope === key ? "bg-[#2980B9] text-white" : "bg-[#F4F6F7] text-[#34495E]"
                  }`}
                  onClick={() => setScope(key)}
                >
                  {key === "all" ? floor("scopeAll") : key === "mine" ? floor("scopeMine") : floor("scopeOpen")}
                </button>
              ))}
              <button
                type="button"
                className={`h-8 rounded-full px-3 text-xs font-semibold ${
                  hallId === "" ? "bg-[#2980B9] text-white" : "bg-[#F4F6F7] text-[#34495E]"
                }`}
                onClick={() => setHallId("")}
              >
                {t("allZones")}
              </button>
              {halls.length > 0
                ? halls.map((hall) => (
                    <button
                      key={hall.id}
                      type="button"
                      className={`h-8 rounded-full px-3 text-xs font-semibold ${
                        hallId === hall.id ? "bg-[#2980B9] text-white" : "bg-[#F4F6F7] text-[#34495E]"
                      }`}
                      onClick={() => setHallId(hall.id)}
                    >
                      {hall.name}
                    </button>
                  ))
                : null}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                className={`${MODAL_INPUT_CLASS} h-9 w-full max-w-[16rem] shrink-0 sm:w-56`}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t("searchTable")}
                aria-label={t("searchTable")}
              />
              {scope === "open" ? (
                <>
                  <button
                    type="button"
                    className={`h-8 rounded-full px-3 text-xs font-semibold ${
                      hallTicketScope === "mine" ? "bg-[#2980B9] text-white" : "bg-[#F4F6F7] text-[#34495E]"
                    }`}
                    onClick={() => setHallTicketScope("mine")}
                  >
                    {tHall("scopeMyOpen")}
                  </button>
                  <button
                    type="button"
                    className={`h-8 rounded-full px-3 text-xs font-semibold ${
                      hallTicketScope === "all" ? "bg-[#2980B9] text-white" : "bg-[#F4F6F7] text-[#34495E]"
                    }`}
                    onClick={() => setHallTicketScope("all")}
                  >
                    {tHall("scopeAllOpen")}
                  </button>
                </>
              ) : null}
              {canManageTables ? (
                <>
                  <button
                    type="button"
                    className={`h-9 rounded-lg px-3 text-xs font-semibold ${editTables ? "bg-[#34495E] text-white" : "border border-[#D5DADF] bg-white"}`}
                    onClick={() => setEditTables((v) => !v)}
                  >
                    {t("editTables")}
                  </button>
                  {newTableDraft ? (
                    <div className="flex flex-wrap items-center gap-1">
                      <input
                        className={`${MODAL_INPUT_CLASS} w-40`}
                        value={newTableName}
                        maxLength={40}
                        placeholder={t("tableNamePlaceholder")}
                        onChange={(e) => setNewTableName(e.target.value)}
                      />
                      <button
                        type="button"
                        className="h-9 w-9 rounded-lg bg-[#2980B9] text-white"
                        disabled={addingTable}
                        onClick={() => void addTable()}
                      >
                        ✓
                      </button>
                      <button
                        type="button"
                        className="h-9 w-9 rounded-lg border"
                        onClick={() => {
                          setNewTableDraft(false);
                          setNewTableName("");
                        }}
                      >
                        ✕
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="h-9 rounded-lg bg-[#2980B9] px-3 text-xs font-semibold text-white"
                      onClick={() => setNewTableDraft(true)}
                    >
                      {t("newTable")}
                    </button>
                  )}
                </>
              ) : null}
              <button
                type="button"
                className="h-9 rounded-lg border border-[#D5DADF] bg-white px-3 text-xs font-semibold"
                onClick={() => setDense((value) => !value)}
              >
                {dense ? t("detailed") : t("compact")}
              </button>
              <button
                type="button"
                className="inline-flex h-9 items-center gap-1 rounded-lg border border-[#D5DADF] bg-white px-3 text-xs font-semibold"
                onClick={() => void load()}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {t("refresh")}
              </button>
              <button
                type="button"
                className="h-9 rounded-lg bg-[#27AE60] px-3 text-xs font-semibold text-white"
                onClick={() =>
                  void openTicket({ serviceChannel: "TAKEAWAY", walkInLabel: floor("takeaway") }, floor("takeaway"), "")
                }
              >
                {t("takeaway")}
              </button>
              <button
                type="button"
                className="h-9 rounded-lg bg-[#1E8449] px-3 text-xs font-semibold text-white"
                onClick={() =>
                  void openTicket({ serviceChannel: "WALK_IN", walkInLabel: t("quickSale") }, t("quickSale"), "")
                }
              >
                {t("quickSale")}
              </button>
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-2">
            {loading && tables.length === 0 ? (
              <p className="p-4 text-sm text-[#7F8C8D]">{tc("loading")}</p>
            ) : null}
            <div className="grid grid-cols-10 gap-1.5">
              {visibleTables.map((table) => {
                const tone = elektraTableTone(table);
                const occupied = tone !== "free" && tone !== "reserved";
                const renaming = renameTableId === table.id;
                const tablePending =
                  table.currentTicketId != null && pendingTicketIds.has(table.currentTicketId);
                const readyCount =
                  table.currentTicketId != null
                    ? (readyByTicket.get(table.currentTicketId) ?? 0)
                    : 0;
                return (
                  <button
                    key={table.id}
                    type="button"
                    aria-label={table.code}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      setTableCtx(table);
                    }}
                    onClick={() => {
                      if (editTables && canManageTables) {
                        setRenameTableId(table.id);
                        setRenameValue(table.name || table.code);
                        return;
                      }
                      if (table.currentTicketId) {
                        void focusTicket(table.currentTicketId, table.code, table.hall?.name ?? "");
                        return;
                      }
                      if (tone === "reserved") {
                        showApiError({ error: t("reservedToast") });
                        return;
                      }
                      setGuestPick(table);
                    }}
                    className={`relative flex w-full min-w-0 flex-col items-center justify-center rounded-md border px-0.5 py-1 text-center shadow-sm ${
                      dense ? "min-h-[4.75rem]" : "min-h-[6.75rem]"
                    } ${TONE_CLASS[tone]}`}
                  >
                    {readyCount > 0 ? (
                      <span className="absolute left-1 top-1 rounded bg-[#27AE60] px-1 text-[0.5625rem] font-bold text-white">
                        {tHall("readyBadge", { count: readyCount })}
                      </span>
                    ) : null}
                    {tablePending ? (
                      <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#E74C3C] px-0.5 text-[0.5625rem] font-bold text-white">
                        !
                      </span>
                    ) : null}
                    {renaming ? (
                      <div className="flex w-full flex-col gap-1 p-1" onClick={(e) => e.stopPropagation()}>
                        <input
                          className={`${MODAL_INPUT_CLASS} text-xs`}
                          value={renameValue}
                          maxLength={40}
                          onChange={(e) => setRenameValue(e.target.value)}
                        />
                        <div className="flex justify-center gap-1">
                          <button
                            type="button"
                            className="h-7 w-7 rounded bg-[#2980B9] text-white"
                            onClick={() => void saveTableRename(table.id)}
                          >
                            ✓
                          </button>
                          <button
                            type="button"
                            className="h-7 w-7 rounded border"
                            onClick={() => setRenameTableId(null)}
                          >
                            ✕
                          </button>
                        </div>
                      </div>
                    ) : occupied ? (
                      <>
                        <span className="text-sm font-bold leading-4">{table.code}</span>
                        <span className="text-[0.625rem] leading-3 opacity-90">
                          {table.dayNo ? `#${table.dayNo}` : table.currentTicketId?.slice(0, 8)}
                        </span>
                        <span className="max-w-full truncate text-[0.625rem] leading-3">{table.waiterLabel || "—"}</span>
                        <span className="text-[0.625rem] leading-3">
                          {t("guests", { count: table.covers ?? 1 })}
                        </span>
                        <span className="text-[0.6875rem] font-semibold tabular-nums leading-3">
                          {(Number(table.openTotalAzn) || 0).toFixed(2)} {tc("azn")}
                        </span>
                        <span className="text-[0.625rem] leading-3 opacity-90">
                          {table.openedAt ? `${bakuTimeLabel(table.openedAt)} · ⏱${elapsedMinutes(table.openedAt)}'` : ""}
                        </span>
                      </>
                    ) : (
                      <span className="text-lg font-semibold">{table.code}</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
          <footer className="flex h-9 shrink-0 items-center justify-between border-t border-[#D5DADF] bg-white px-3 text-xs">
            <div className="flex flex-wrap gap-3">
              {(
                [
                  ["free", t("legendFree"), "bg-white ring-1 ring-[#D5DADF]"],
                  ["order", t("legendOrder"), "bg-[#2980B9]"],
                  ["precheck", t("legendPrecheck"), "bg-[#D68910]"],
                  ["awaiting", t("legendAwaiting"), "bg-[#1E8449]"],
                  ["reserved", t("legendReserved"), "bg-[#7F8C8D]"],
                ] as const
              ).map(([id, label, swatch]) => (
                <span key={id} className="inline-flex items-center gap-1">
                  <span className={`h-2.5 w-2.5 rounded-full ${swatch}`} />
                  {label}
                </span>
              ))}
            </div>
            <span className="font-semibold tabular-nums">
              {t("openSummary", { count: openTables.length, amount: openTotal.toFixed(2) })}
            </span>
          </footer>
        </>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-[#D5DADF] bg-white px-3 py-2">
            <button
              type="button"
              className="h-9 rounded-lg bg-[#2980B9] px-3 text-sm font-semibold text-white"
              onClick={() => void leaveOrderScreen()}
            >
              {t("backHall")}
            </button>
            <span className="rounded-full bg-[#EAF3FB] px-2.5 py-1 text-xs font-semibold text-[#2980B9]">
              {t("tableBadge", { table: caption, hall: hallName || t("allZones") })}
            </span>
            <button
              type="button"
              className="rounded-full bg-[#F4F6F7] px-2.5 py-1 text-xs font-semibold"
              onClick={() => setCoversEdit(true)}
            >
              {t("guests", { count: covers })}
            </button>
            <span className="rounded-full bg-[#F4F6F7] px-2.5 py-1 text-xs font-semibold">
              {ticket?.waiterLabel || staffName}
            </span>
            <input
              className={`${MODAL_INPUT_CLASS} min-w-[10rem] flex-1`}
              type="search"
              value={menuQuery}
              onChange={(e) => setMenuQuery(e.target.value)}
              placeholder={floor("menuSearch")}
            />
            <button
              type="button"
              className={`h-9 rounded-lg px-3 text-xs font-semibold ${
                photosOn ? "bg-[#2980B9] text-white" : "border border-[#D5DADF] bg-white"
              }`}
              onClick={() => setPhotosOn((value) => !value)}
            >
              {t("photos")}
            </button>
          </div>
          <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[15%_minmax(0,55%)_30%]">
            <aside className="flex gap-1 overflow-x-auto border-r border-[#D5DADF] bg-white p-2 lg:flex-col lg:overflow-y-auto">
              {showFast ? (
                <button
                  type="button"
                  className={`min-h-12 shrink-0 rounded-md px-3 text-left text-sm font-semibold ${
                    categoryId === "fast" ? "bg-[#2980B9] text-white" : "bg-[#F4F6F7]"
                  }`}
                  onClick={() => setCategoryId("fast")}
                >
                  {t("fast")}
                </button>
              ) : null}
              <button
                type="button"
                className={`min-h-12 shrink-0 rounded-md px-3 text-left text-sm font-semibold ${
                  categoryId === "all" ? "bg-[#2980B9] text-white" : "bg-[#F4F6F7]"
                }`}
                onClick={() => setCategoryId("all")}
              >
                {t("allDishes")}
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  className={`min-h-12 shrink-0 rounded-md px-3 text-left text-sm font-semibold ${
                    categoryId === cat.id ? "bg-[#2980B9] text-white" : "bg-[#F4F6F7]"
                  }`}
                  onClick={() => setCategoryId(cat.id)}
                >
                  {cat.name}
                </button>
              ))}
            </aside>
            <section className="min-h-0 overflow-y-auto p-2">
              <div className={`grid gap-2 ${photosOn ? "grid-cols-2 md:grid-cols-3 xl:grid-cols-4" : "grid-cols-3 md:grid-cols-4 xl:grid-cols-6"}`}>
                {visibleDishes.map((item) => {
                  const qty = qtyByItem.get(item.id) ?? qtyByItem.get(item.name) ?? 0;
                  const stopped = soldOut.has(item.id);
                  return (
                    <div key={item.id} className="relative">
                      <button
                        type="button"
                        disabled={stopped}
                        onClick={() => void addDish(item)}
                        className={`flex w-full flex-col rounded-md border border-[#D5DADF] bg-white p-2 text-left ${
                          photosOn ? "min-h-[9.5rem]" : "min-h-14"
                        } ${stopped ? "opacity-40" : "hover:border-[#2980B9]"}`}
                      >
                        <DishPhoto
                          name={item.name}
                          imageUrl={item.imageUrl}
                          categoryName={item.categoryName}
                          photosOn={photosOn}
                        />
                        <span className="mt-1 line-clamp-2 text-sm font-semibold leading-4">{item.name}</span>
                        <span className="mt-auto text-sm font-bold tabular-nums text-[#1E8449]">
                          {Number(item.priceAzn).toFixed(2)} {tc("azn")}
                        </span>
                      </button>
                      {qty > 0 ? (
                        <span className="absolute left-1 top-1 rounded-full bg-[#2980B9] px-1.5 text-[0.6875rem] font-bold text-white">
                          {qty}
                        </span>
                      ) : null}
                      {stopped ? (
                        <span className="absolute right-7 top-1 rounded bg-[#C0392B] px-1 text-[0.625rem] font-bold text-white">
                          {t("stop")}
                        </span>
                      ) : null}
                      <button
                        type="button"
                        className="absolute right-1 top-1 rounded bg-white/90 p-1 text-[#7F8C8D]"
                        aria-label={floor("modifiersTitle")}
                        onClick={() => setModifierDish(item)}
                      >
                        <Info className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
            <aside className="flex min-h-0 flex-col border-l border-[#D5DADF] bg-white">
              <div className="shrink-0 border-b border-[#D5DADF] p-3">
                <p className="text-sm font-semibold">
                  {caption} {ticket?.dayNo ? `#${ticket.dayNo}` : ""}
                </p>
                <p className="text-xs text-[#7F8C8D]">
                  {ticket?.openedAt ? `${bakuTimeLabel(ticket.openedAt)} · ⏱${elapsedMinutes(ticket.openedAt)}'` : ""}
                </p>
                <div className="mt-2 flex flex-wrap gap-1">
                  <button
                    type="button"
                    className={`h-7 rounded-full px-2 text-xs ${guestFilter === 0 ? "bg-[#2980B9] text-white" : "bg-[#F4F6F7]"}`}
                    onClick={() => setGuestFilter(0)}
                  >
                    {t("guestAll")}
                  </button>
                  {Array.from({ length: covers }, (_, i) => i + 1).map((seat) => (
                    <button
                      key={seat}
                      type="button"
                      className={`h-7 rounded-full px-2 text-xs ${guestFilter === seat ? "bg-[#2980B9] text-white" : "bg-[#F4F6F7]"}`}
                      onClick={() => setGuestFilter(seat)}
                    >
                      {seat}
                    </button>
                  ))}
                </div>
                <div className="mt-2 flex flex-wrap gap-1">
                  {[
                    [1, t("courseNow")],
                    [2, t("courseWait")],
                    [3, t("courseN", { n: 2 })],
                  ].map(([value, label]) => (
                    <button
                      key={String(value)}
                      type="button"
                      className={`h-7 rounded-full px-2 text-xs ${course === value ? "bg-[#2980B9] text-white" : "bg-[#F4F6F7]"}`}
                      onClick={() => setCourse(Number(value))}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto p-3">
                {paying && ticket ? (
                  <TicketPaymentsPanel
                    ticketId={ticket.id}
                    dueAzn={grand}
                    canPay={canPay}
                    fiscalRoute={fiscalRoute}
                    guestCount={covers}
                    showCashQuickButtons
                    onPaid={(result) => {
                      setPayResult({
                        ticketId: ticket.id,
                        dayNo: ticket.dayNo,
                        amount: Number(result?.amount ?? grand),
                        change: null,
                        fiscal: parsePayFiscalUi(result),
                      });
                      setPaying(false);
                      window.dispatchEvent(new Event("era-fnb-shift-refresh"));
                    }}
                    onRefresh={async () => {
                      if (!ticket?.id) return;
                      const res = await fetch(`/api/tickets/${ticket.id}`);
                      const data = await res.json().catch(() => null);
                      if (data) setTicket(data);
                    }}
                  />
                ) : (
                  <>
                    <p className="mb-1 text-xs font-semibold uppercase text-[#7F8C8D]">{t("sentKitchen")}</p>
                    {sentLines.map((line) => (
                      <NewModeLineRow
                        key={line.id}
                        line={line}
                        azn={tc("azn")}
                        locale={locale}
                        readOnly
                        canVoid={canVoid}
                        canIkram={canIkram}
                        reasons={lineReasons}
                        openTickets={openTickets}
                        ticketId={ticket!.id}
                        pendingApproval={pendingLineIds.has(line.id)}
                        onMenuOpen={() => void fetchOpenTickets().then(setOpenTickets)}
                        onMoveLine={(lineId) => {
                          setMoveLinesPreselect([lineId]);
                          setMoveLinesOpen(true);
                        }}
                        onReload={async () => {
                          const res = await fetch(`/api/tickets/${ticket!.id}`);
                          const data = await res.json().catch(() => null);
                          if (data) setTicket(data);
                          void refreshPendingManager();
                        }}
                      />
                    ))}
                    <p className="mb-1 mt-3 text-xs font-semibold uppercase text-[#7F8C8D]">{t("newLines")}</p>
                    {newLines.length === 0 ? <p className="text-xs text-[#7F8C8D]">{floor("ticketEmpty")}</p> : null}
                    {newLines.map((line) => (
                      <NewModeLineRow
                        key={line.id}
                        line={line}
                        azn={tc("azn")}
                        locale={locale}
                        canVoid={canVoid}
                        canIkram={canIkram}
                        reasons={lineReasons}
                        openTickets={openTickets}
                        ticketId={ticket!.id}
                        pendingApproval={pendingLineIds.has(line.id)}
                        onQty={changeQty}
                        onMenuOpen={() => void fetchOpenTickets().then(setOpenTickets)}
                        onMoveLine={(lineId) => {
                          setMoveLinesPreselect([lineId]);
                          setMoveLinesOpen(true);
                        }}
                        onReload={async () => {
                          const res = await fetch(`/api/tickets/${ticket!.id}`);
                          const data = await res.json().catch(() => null);
                          if (data) setTicket(data);
                          void refreshPendingManager();
                        }}
                      />
                    ))}
                  </>
                )}
              </div>
              <div className="shrink-0 border-t border-[#D5DADF] p-3">
                <div className="mb-2 space-y-0.5 text-xs">
                  <div className="flex justify-between">
                    <span>{t("subtotal")}</span>
                    <span className="tabular-nums">{subtotal.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>{t("discount")}</span>
                    <span className="tabular-nums">{discountAzn.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>{t("service")}</span>
                    <span className="tabular-nums">{serviceAzn.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-sm font-bold">
                    <span>{t("grand")}</span>
                    <span className="tabular-nums">
                      {grand.toFixed(2)} {tc("azn")}
                    </span>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    className="col-span-2 h-11 rounded-lg bg-[#2980B9] text-sm font-semibold text-white"
                    onClick={() => void sendKitchen()}
                  >
                    {t("toKitchen", { count: newLines.length })}
                  </button>
                  <button
                    type="button"
                    className="h-10 rounded-lg border border-[#D5DADF] text-sm font-semibold disabled:opacity-40"
                    onClick={() => void printPrecheck()}
                    disabled={liveLines.length === 0 || pr2Blocked || opsBusy}
                  >
                    {t("precheck")}
                  </button>
                  <button
                    type="button"
                    className="h-10 rounded-lg bg-[#27AE60] text-sm font-semibold text-white"
                    onClick={() => setPaying(true)}
                    disabled={!canPay || pr2Blocked}
                    title={
                      nothingToPay
                        ? tPay("nothingToPay")
                        : !canPay
                          ? floor("discountDenied")
                          : t("pay")
                    }
                  >
                    {nothingToPay ? tPay("closeCheck") : t("pay")}
                  </button>
                  {canPay && !nothingToPay ? (
                    <button
                      type="button"
                      className="h-10 rounded-lg border text-xs font-semibold"
                      disabled={opsBusy}
                      onClick={() => {
                        setCashReceived(grand.toFixed(2));
                        setCashPayOpen(true);
                      }}
                    >
                      {floor("payCash")}
                    </button>
                  ) : null}
                  {canPay && !nothingToPay ? (
                    <button
                      type="button"
                      className="h-10 rounded-lg border text-xs font-semibold"
                      disabled={opsBusy || pr2Blocked}
                      onClick={() => setCardConfirmOpen(true)}
                    >
                      {floor("payCard")}
                    </button>
                  ) : null}
                  {hotelMode ? (
                    <button
                      type="button"
                      className="col-span-2 h-10 rounded-lg border text-xs font-semibold"
                      onClick={() => setPaying(true)}
                    >
                      {t("toRoom")}
                    </button>
                  ) : null}
                </div>
              </div>
            </aside>
          </div>
        </div>
      )}

      {guestPick || coversEdit ? (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#34495E]/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-lg">
            <h2 className="mb-3 text-base font-semibold">
              {coversEdit
                ? t("guestPick", { table: caption })
                : t("guestPick", { table: guestPick?.code ?? "" })}
            </h2>
            <div className="grid grid-cols-4 gap-2">
              {[1, 2, 3, 4, 5, 6, 7, 8].map((count) => (
                <button
                  key={count}
                  type="button"
                  className="h-12 rounded-lg bg-[#EAF3FB] text-base font-semibold text-[#2980B9]"
                  onClick={() => {
                    if (coversEdit) {
                      setTicket((prev) => (prev ? { ...prev, covers: count } : prev));
                      void persistCovers(count);
                      setCoversEdit(false);
                      return;
                    }
                    if (guestPick) void startTable(guestPick, count);
                  }}
                >
                  {count}
                </button>
              ))}
            </div>
            <div className="mt-3 flex gap-2">
              <input
                className={`${MODAL_INPUT_CLASS} flex-1`}
                type="number"
                min={1}
                value={customGuests}
                onChange={(e) => setCustomGuests(e.target.value)}
                aria-label={t("customGuests")}
              />
              <button
                type="button"
                className="h-10 rounded-lg bg-[#2980B9] px-3 text-sm font-semibold text-white"
                onClick={() => {
                  const n = Math.max(1, Number(customGuests) || 1);
                  if (coversEdit) {
                    setTicket((prev) => (prev ? { ...prev, covers: n } : prev));
                    void persistCovers(n);
                    setCoversEdit(false);
                    return;
                  }
                  if (guestPick) void startTable(guestPick, n);
                }}
              >
                {coversEdit ? tc("save") : t("startTable")}
              </button>
            </div>
            <button
              type="button"
              className="mt-3 text-sm text-[#7F8C8D]"
              onClick={() => {
                setGuestPick(null);
                setCoversEdit(false);
              }}
            >
              {tc("cancel")}
            </button>
          </div>
        </div>
      ) : null}

      <OpenTicketsModal
        open={openTicketsOpen}
        rows={openTickets}
        onClose={() => {
          setOpenTicketsOpen(false);
          setPendingAfterPick(null);
        }}
        onSelect={(row) => {
          setOpenTicketsOpen(false);
          const pending = pendingAfterPick;
          setPendingAfterPick(null);
          void (async () => {
            if (pending?.type === "moveTable") {
              setMoveTicketId(row.id);
              setMoveOpen(true);
              return;
            }
            if (pending?.type === "voidTicket") {
              setVoidTicketId(row.id);
              setVoidOpen(true);
              return;
            }
            if (pending?.type === "discount") {
              setDiscountTicketId(row.id);
              setDiscountOpen(true);
              return;
            }
            if (pending?.type === "mergeTables") {
              await focusTicket(row.id, row.table?.code ?? "—", "");
              setMergeOpen(true);
              setOpenTickets(await fetchOpenTickets());
              return;
            }
            if (pending?.type === "ikramZayi") {
              await focusTicket(row.id, row.table?.code ?? "—", "");
              setIkramOpen(true);
              return;
            }
            if (pending?.type === "moveLines") {
              await focusTicket(row.id, row.table?.code ?? "—", "");
              setMoveLinesOpen(true);
              return;
            }
            const view = await focusTicket(row.id, row.table?.code ?? "—", "");
            if (pending?.type === "addDish" && pending.dish && view) {
              const menuItem = categories.flatMap((c) => c.items).find((i) => i.id === pending.dish!.id);
              if (menuItem) await addDish(menuItem, undefined, undefined, view);
            }
          })();
        }}
      />
      <MoveTableModal
        open={moveOpen}
        tables={tables}
        ticketId={moveTicketId ?? ticket?.id ?? null}
        fromTableCode={caption}
        currentOutletId={outletId}
        canTransferOutlets={canTransferOutlets}
        busy={opsBusy}
        hasPermission={canMove}
        hasTransferPermission={canTransferOutlets}
        onClose={() => setMoveOpen(false)}
        onMoved={() => void load()}
        onBusyChange={setOpsBusy}
      />
      <MergeTablesModal
        open={mergeOpen}
        targetId={ticket?.id ?? null}
        sources={openTickets}
        sourceId={mergeSourceId}
        busy={opsBusy}
        hasPermission={canMove}
        hasTransferPermission={canTransferOutlets}
        currentOutletId={outletId}
        canTransferOutlets={canTransferOutlets}
        onSourceId={setMergeSourceId}
        onClose={() => setMergeOpen(false)}
        onMerged={() => void load()}
        onBusyChange={setOpsBusy}
      />
      <VoidTicketModal
        open={voidOpen}
        ticketId={voidTicketId ?? ticket?.id ?? null}
        busy={opsBusy}
        hasPermission={canVoid}
        onClose={() => setVoidOpen(false)}
        onVoided={() => {
          setScreen("hall");
          setTicket(null);
          void load();
        }}
        onBusyChange={setOpsBusy}
      />
      <DiscountModal
        open={discountOpen}
        ticketId={discountTicketId ?? ticket?.id ?? null}
        value={discountPctInput}
        busy={opsBusy}
        hasPermission={canDiscount}
        onValue={setDiscountPctInput}
        onClose={() => setDiscountOpen(false)}
        onSaved={async () => {
          if (ticket?.id) {
            const res = await fetch(`/api/tickets/${ticket.id}`);
            const data = await res.json().catch(() => null);
            if (data) setTicket(data);
          }
        }}
        onBusyChange={setOpsBusy}
      />

      <MoveLinesModal
        open={moveLinesOpen}
        ticketId={ticket?.id ?? null}
        fromLabel={caption}
        lines={ticket?.lines ?? []}
        targets={openTickets}
        freeTables={freeTables}
        initialSelected={moveLinesPreselect}
        busy={opsBusy}
        canTransferOutlets={canTransferOutlets}
        hasTransferPermission={canTransferOutlets}
        currentOutletId={outletId}
        onClose={() => {
          setMoveLinesOpen(false);
          setMoveLinesPreselect(undefined);
        }}
        onMoved={async () => {
          if (ticket?.id) {
            const res = await fetch(`/api/tickets/${ticket.id}`);
            const data = await res.json().catch(() => null);
            if (data) setTicket(data);
          }
          await load();
        }}
        onBusyChange={setOpsBusy}
      />
      <IkramZayiModal
        open={ikramOpen}
        ticketId={ticket?.id ?? null}
        lines={ticket?.lines ?? []}
        busy={opsBusy}
        hasIkramPermission={canIkram}
        hasVoidPermission={canVoid}
        onClose={() => setIkramOpen(false)}
        onBusyChange={setOpsBusy}
        onDone={async () => {
          if (ticket?.id) {
            const res = await fetch(`/api/tickets/${ticket.id}`);
            const data = await res.json().catch(() => null);
            if (data) setTicket(data);
          }
        }}
      />

      {cashPayOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#34495E]/40 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-lg">
            <h2 className="mb-3 text-base font-semibold">{tPay("cashTitle")}</h2>
            <label className="text-sm">
              {tPay("received")}
              <input
                className={`${MODAL_INPUT_CLASS} mt-1 w-full`}
                value={cashReceived}
                onChange={(e) => setCashReceived(e.target.value)}
                inputMode="decimal"
              />
            </label>
            {Number(cashReceived) > grand ? (
              <p className="mt-2 text-sm text-[#1E8449]">
                {floor("changeDue", { amount: (Number(cashReceived) - grand).toFixed(2) })}
              </p>
            ) : null}
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" className="rounded border px-3 py-2 text-sm" onClick={() => setCashPayOpen(false)}>
                {tc("cancel")}
              </button>
              <button
                type="button"
                className="rounded bg-[#27AE60] px-3 py-2 text-sm font-semibold text-white"
                disabled={opsBusy}
                onClick={() => {
                  setCashPayOpen(false);
                  void pay("CASH", Number(cashReceived) || grand);
                }}
              >
                {floor("payCash")}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {payResult ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#34495E]/40 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 text-center shadow-lg">
            <h2 className="text-lg font-semibold">{tPay("payResult")}</h2>
            <p className="mt-2 text-sm">
              #{payResult.dayNo ?? "—"} · {payResult.amount.toFixed(2)} {tc("azn")}
            </p>
            {payResult.change != null && payResult.change > 0 ? (
              <p className="text-sm text-[#1E8449]">
                {floor("changeDue", { amount: payResult.change.toFixed(2) })}
              </p>
            ) : null}
            <div className="mt-3 space-y-1 text-xs text-[#34495E]">
              {payResult.fiscal.kind === "done" ? (
                <>
                  <p className="font-semibold text-[#1E8449]">{tPay("fiscalDone")}</p>
                  {payResult.fiscal.receiptId ? (
                    <p>{tPay("fiscalReceiptId", { id: payResult.fiscal.receiptId })}</p>
                  ) : null}
                  {payResult.fiscal.qrPayload ? (
                    <p className="break-all">
                      {tPay("fiscalQr")}: {payResult.fiscal.qrPayload}
                    </p>
                  ) : null}
                </>
              ) : payResult.fiscal.kind === "not_configured" ? (
                <p>{tPay("fiscalNotConfigured")}</p>
              ) : payResult.fiscal.kind === "delegated_hotel" ? (
                <p>{tPay("fiscalDelegated")}</p>
              ) : payResult.fiscal.kind === "skipped" ? (
                <p>{tPay("fiscalSkipped", { reason: payResult.fiscal.reason })}</p>
              ) : (
                <p className="text-[#7F8C8D]">{tPay("fiscalPending")}</p>
              )}
            </div>
            {payResult.fiscal.kind === "pending" || payResult.fiscal.kind === "skipped" ? (
              <button
                type="button"
                className="mt-3 rounded-lg border border-[#2980B9] px-3 py-2 text-xs font-semibold text-[#2980B9]"
                onClick={() => setFiscalRetryPinOpen(true)}
              >
                {tPay("fiscalRetry")}
              </button>
            ) : null}
            <button
              type="button"
              className="mt-4 rounded-lg bg-[#2980B9] px-4 py-2 text-sm font-semibold text-white"
              onClick={() => {
                setPayResult(null);
                setTicket(null);
                setScreen("hall");
                void load();
              }}
            >
              {tc("ok", { defaultValue: "OK" })}
            </button>
          </div>
        </div>
      ) : null}

      <UnsentChoiceModal
        open={unsentUi != null}
        title={tUnsent("title")}
        message={tUnsent("message", { count: unsentUi?.count ?? 0 })}
        sendLabel={unsentLabels.send}
        skipLabel={unsentLabels.skip}
        cancelLabel={unsentLabels.cancel}
        onChoose={resolveUnsent}
      />

      <ModalShell
        open={cardConfirmOpen}
        onClose={() => setCardConfirmOpen(false)}
        title={tPay("cardConfirmTitle")}
        maxWidthClass="max-w-sm"
      >
        <p className="text-sm">{tPay("cardConfirm", { amount: grand.toFixed(2) })}</p>
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" className={SECONDARY_BUTTON_CLASS} onClick={() => setCardConfirmOpen(false)}>
            {tc("cancel")}
          </button>
          <button
            type="button"
            className="rounded-lg bg-[#27AE60] px-4 py-2 text-sm font-semibold text-white"
            onClick={() => {
              setCardConfirmOpen(false);
              void pay("CARD");
            }}
          >
            {floor("payCard")}
          </button>
        </div>
      </ModalShell>

      {tableCtx ? (
        <ModalShell open onClose={() => setTableCtx(null)} title={tableCtx.code} maxWidthClass="max-w-xs">
          <ul className="m-0 list-none space-y-1 p-0">
            {tableCtx.currentTicketId ? (
              <li>
                <button
                  type="button"
                  className="w-full rounded px-3 py-2 text-left text-sm hover:bg-[#F4F6F7]"
                  onClick={() => {
                    void focusTicket(tableCtx.currentTicketId!, tableCtx.code, tableCtx.hall?.name ?? "");
                    setTableCtx(null);
                  }}
                >
                  {tHall("ctxOpen")}
                </button>
              </li>
            ) : null}
            {canManageTables ? (
              <li>
                <button
                  type="button"
                  className="w-full rounded px-3 py-2 text-left text-sm hover:bg-[#F4F6F7]"
                  onClick={() => {
                    setRenameTableId(tableCtx.id);
                    setRenameValue(tableCtx.name || tableCtx.code);
                    setTableCtx(null);
                  }}
                >
                  {tHall("ctxRename")}
                </button>
              </li>
            ) : null}
            {tableCtx.currentTicketId ? (
              <li>
                <button
                  type="button"
                  className="w-full rounded px-3 py-2 text-left text-sm hover:bg-[#F4F6F7]"
                  disabled={pr2Blocked}
                  onClick={() => {
                    void (async () => {
                      const id = tableCtx.currentTicketId!;
                      setMoveTicketId(id);
                      setMoveOpen(true);
                      setTableCtx(null);
                      const row = tables.find((tbl) => tbl.currentTicketId === id);
                      if (row) setCaption(row.code);
                    })();
                  }}
                >
                  {tHall("ctxMove")}
                </button>
              </li>
            ) : null}
          </ul>
        </ModalShell>
      ) : null}

      <ManagerPinModal
        open={fiscalRetryPinOpen}
        requireLogin={false}
        busy={opsBusy}
        onClose={() => setFiscalRetryPinOpen(false)}
        onSubmit={async (pin) => {
          if (!payResult?.ticketId) return;
          const managerPin = typeof pin === "string" ? pin : pin.pin;
          setOpsBusy(true);
          try {
            const data = await retryTicketFiscal(payResult.ticketId, managerPin);
            setPayResult((prev) =>
              prev ? { ...prev, fiscal: parsePayFiscalUi(data) } : prev,
            );
            setFiscalRetryPinOpen(false);
            showSuccess(tPay("fiscalOk"));
          } catch (err) {
            showApiError(err as { error?: string }, tc("failed"));
          } finally {
            setOpsBusy(false);
          }
        }}
      />

      <ModifierPickerModal
        open={modifierDish != null}
        menuItemId={modifierDish?.id ?? ""}
        dishName={modifierDish?.name ?? ""}
        basePriceAzn={modifierDish ? Number(modifierDish.priceAzn) : undefined}
        onClose={() => setModifierDish(null)}
        onConfirm={(picked, portion) => {
          const dish = modifierDish;
          setModifierDish(null);
          if (dish) void addDish(dish, picked, portion);
        }}
      />

      <NewModeGuestSearchModal
        open={guestSearchOpen}
        onClose={() => setGuestSearchOpen(false)}
        linkTicketId={screen === "order" ? ticket?.id : null}
        onLinked={() => void load()}
      />
      <NewModePublicMenuModal open={publicMenuOpen} onClose={() => setPublicMenuOpen(false)} outletId={outletId} />
    </div>
    </ManagerApprovalProvider>
  );
}
