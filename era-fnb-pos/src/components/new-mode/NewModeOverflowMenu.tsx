"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType, type KeyboardEvent } from "react";
import { useTranslations } from "next-intl";
import {
  ArrowLeftRight,
  Ban,
  Bell,
  ChefHat,
  ChevronRight,
  ClipboardList,
  DoorOpen,
  FileBarChart,
  FileText,
  Gift,
  LayoutDashboard,
  LogOut,
  Menu,
  Merge,
  MoreVertical,
  Percent,
  Printer,
  Receipt,
  RefreshCw,
  Settings,
  Store,
  Table,
  UserRound,
  Users,
  UtensilsCrossed,
  Wallet,
} from "lucide-react";
import { useOpsNavProfile } from "@era/satellite-kit/ui";
import { fnbCan } from "@/lib/auth/permission-check";
import { PERMISSIONS } from "@/lib/auth/permissions";
import {
  canShowNewModeGarson,
  canShowNewModeKds,
  canShowNewModePrintQueue,
} from "@/lib/new-mode/kitchen-print-menu";
import { HOTEL_READ_IN_HOUSE } from "@/lib/auth/read-permission-sets";

export type NewModeMenuAction =
  | "garson"
  | "kds"
  | "printQueue"
  | "moveTable"
  | "mergeTables"
  | "moveLines"
  | "voidTicket"
  | "ikramZayi"
  | "discount"
  | "precheck"
  | "openTickets"
  | "closedTickets"
  | "periodChecks"
  | "dashboard"
  | "unprintedOrders"
  | "hotelGuests"
  | "publicMenu"
  | "kitchenDelivery"
  | "cashPanel"
  | "refresh"
  | "switchStaff"
  | "logout"
  | "directoriesMenu"
  | "directoriesTables"
  | "directoriesRoster"
  | "directoriesAccess"
  | "settings"
  | "printers"
  | "managerRequests"
  | "xReport"
  | "zReport";

type Props = {
  me: { role?: string; permissions?: string[]; pin?: boolean } | null;
  hotelMode: boolean;
  screen: "hall" | "order";
  mayCloseShift: boolean;
  maySales: boolean;
  pendingManagerCount?: number;
  onAction: (action: NewModeMenuAction) => void;
};

type Leaf = { kind: "leaf"; id: NewModeMenuAction; label: string; icon: ComponentType<{ className?: string }>; iconClass: string; badge?: number };
type Branch = {
  kind: "branch";
  id: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
  iconClass: string;
  children: Leaf[];
};
type Group = {
  id: string;
  title: string;
  headerIcon: ComponentType<{ className?: string }>;
  accentBar: string;
  headerIconClass: string;
  entries: (Leaf | Branch)[];
};

const APP_VERSION = "0.1.0";

const ICONS: Record<NewModeMenuAction, ComponentType<{ className?: string }>> = {
  moveTable: ArrowLeftRight,
  mergeTables: Merge,
  moveLines: ArrowLeftRight,
  voidTicket: Ban,
  ikramZayi: Gift,
  discount: Percent,
  precheck: Receipt,
  managerRequests: Bell,
  garson: UtensilsCrossed,
  kds: ChefHat,
  cashPanel: Wallet,
  openTickets: ClipboardList,
  closedTickets: FileText,
  periodChecks: FileBarChart,
  dashboard: LayoutDashboard,
  unprintedOrders: Printer,
  hotelGuests: Users,
  xReport: FileBarChart,
  zReport: FileBarChart,
  directoriesMenu: Menu,
  directoriesTables: Table,
  directoriesRoster: UserRound,
  directoriesAccess: DoorOpen,
  printers: Printer,
  kitchenDelivery: ChefHat,
  publicMenu: Store,
  settings: Settings,
  printQueue: Printer,
  refresh: RefreshCw,
  switchStaff: UserRound,
  logout: LogOut,
};

const ICON_TONE: Partial<Record<NewModeMenuAction, string>> = {
  moveTable: "text-[#2980B9]",
  mergeTables: "text-[#8E44AD]",
  moveLines: "text-[#16A085]",
  voidTicket: "text-[#C0392B]",
  ikramZayi: "text-[#D68910]",
  discount: "text-[#9B59B6]",
  precheck: "text-[#2E86C1]",
  managerRequests: "text-[#E74C3C]",
  garson: "text-[#27AE60]",
  kds: "text-[#E67E22]",
  cashPanel: "text-[#1E8449]",
  openTickets: "text-[#2980B9]",
  closedTickets: "text-[#5D6D7E]",
  periodChecks: "text-[#8E44AD]",
  dashboard: "text-[#2C3E50]",
  unprintedOrders: "text-[#D35400]",
  hotelGuests: "text-[#3498DB]",
  xReport: "text-[#1ABC9C]",
  zReport: "text-[#C0392B]",
  directoriesMenu: "text-[#D68910]",
  directoriesTables: "text-[#2980B9]",
  directoriesRoster: "text-[#27AE60]",
  directoriesAccess: "text-[#8E44AD]",
  printers: "text-[#34495E]",
  kitchenDelivery: "text-[#E67E22]",
  publicMenu: "text-[#16A085]",
  settings: "text-[#7F8C8D]",
  printQueue: "text-[#D35400]",
  refresh: "text-[#2980B9]",
  switchStaff: "text-[#27AE60]",
  logout: "text-[#C0392B]",
};

const GROUP_HEADER: Record<
  string,
  { headerIcon: ComponentType<{ className?: string }>; accentBar: string; headerIconClass: string }
> = {
  sales: { headerIcon: Store, accentBar: "bg-[#2980B9]", headerIconClass: "text-[#2980B9]" },
  lists: { headerIcon: ClipboardList, accentBar: "bg-[#8E44AD]", headerIconClass: "text-[#8E44AD]" },
  settings: { headerIcon: Settings, accentBar: "bg-[#D68910]", headerIconClass: "text-[#D68910]" },
  system: { headerIcon: RefreshCw, accentBar: "bg-[#1E8449]", headerIconClass: "text-[#1E8449]" },
};

const BRANCH_TONE: Record<string, string> = {
  tableOps: "text-[#2980B9]",
  posOps: "text-[#E67E22]",
  kitchenOps: "text-[#27AE60]",
  directories: "text-[#D68910]",
};

function leaf(id: NewModeMenuAction, label: string, badge?: number): Leaf {
  return {
    kind: "leaf",
    id,
    label,
    icon: ICONS[id],
    iconClass: ICON_TONE[id] ?? "text-[#5D6D7E]",
    badge,
  };
}

export default function NewModeOverflowMenu({
  me,
  hotelMode,
  screen,
  mayCloseShift,
  maySales,
  pendingManagerCount = 0,
  onAction,
}: Props) {
  const t = useTranslations("newMode.menu");
  const tm = useTranslations("newMode.managerRequests");
  const ta = useTranslations("newMode.approval");
  const ts = useTranslations("newMode.shift");
  const { profile, status: navStatus } = useOpsNavProfile();
  const [open, setOpen] = useState(false);
  const [flyoutId, setFlyoutId] = useState<string | null>(null);
  const [flyoutTop, setFlyoutTop] = useState(0);
  const [focusBranchId, setFocusBranchId] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuShellRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const branchRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const navProfile = navStatus === "ready" ? profile : null;
  const touchModeRef = useRef(false);

  const groups = useMemo((): Group[] => {
    const salesEntries: (Leaf | Branch)[] = [];
    const listEntries: Leaf[] = [];
    const settingsEntries: (Leaf | Branch)[] = [];
    const systemEntries: Leaf[] = [];

    const canMove = fnbCan(me, PERMISSIONS.TICKETS_MOVE);
    const canLines = fnbCan(me, PERMISSIONS.TICKETS_LINES);
    const canVoid = fnbCan(me, PERMISSIONS.TICKETS_VOID);
    const canDiscount = fnbCan(me, PERMISSIONS.TICKETS_DISCOUNT);
    const canSales = fnbCan(me, PERMISSIONS.SCREEN_SALES);
    const canCloseShift = fnbCan(me, PERMISSIONS.SHIFTS_CLOSE);
    const canAdmin = fnbCan(me, PERMISSIONS.SCREEN_ADMIN_SETTINGS);
    const needs = ta("needsConfirmation");
    const withNeed = (label: string, allowed: boolean) => (allowed ? label : `${label} · ${needs}`);

    if (screen === "hall" || screen === "order") {
      const tableOps: Leaf[] = [];
      tableOps.push(leaf("moveTable", withNeed(t("moveTable"), canMove)));
      tableOps.push(leaf("mergeTables", withNeed(t("mergeTables"), canMove)));
      if (canLines) {
        tableOps.push(leaf("moveLines", t("moveLines")));
      }
      if (tableOps.length) {
        salesEntries.push({
          kind: "branch",
          id: "tableOps",
          label: t("subTableOps"),
          icon: Table,
          iconClass: BRANCH_TONE.tableOps,
          children: tableOps,
        });
      }

      const posOps: Leaf[] = [];
      posOps.push(leaf("voidTicket", withNeed(t("voidTicket"), canVoid)));
      posOps.push(leaf("ikramZayi", withNeed(t("ikramZayi"), fnbCan(me, PERMISSIONS.TICKETS_IKRAM))));
      posOps.push(leaf("discount", withNeed(t("discount"), canDiscount)));
      if (screen === "order") {
        posOps.push(leaf("precheck", t("precheck")));
      }
      posOps.push(
        leaf("managerRequests", tm("menu"), pendingManagerCount > 0 ? pendingManagerCount : undefined),
      );
      salesEntries.push({
        kind: "branch",
        id: "posOps",
        label: t("subPosOps"),
        icon: UtensilsCrossed,
        iconClass: BRANCH_TONE.posOps,
        children: posOps,
      });

      const kitchenOps: Leaf[] = [];
      if (canShowNewModeGarson(me, navProfile)) {
        kitchenOps.push(leaf("garson", t("waiterReadyDishes")));
      }
      if (canShowNewModeKds(me, navProfile)) {
        kitchenOps.push(leaf("kds", t("kitchen")));
      }
      if (kitchenOps.length) {
        salesEntries.push({
          kind: "branch",
          id: "kitchenOps",
          label: t("subKitchen"),
          icon: ChefHat,
          iconClass: BRANCH_TONE.kitchenOps,
          children: kitchenOps,
        });
      }

      if (canCloseShift || canSales) {
        salesEntries.push(leaf("cashPanel", t("cashPanel")));
      }
    }

    listEntries.push(leaf("openTickets", t("openTickets")));
    if (canSales) {
      listEntries.push(leaf("closedTickets", t("closedTickets")));
      listEntries.push(leaf("periodChecks", t("periodChecks")));
      listEntries.push(leaf("dashboard", t("dashboard")));
      listEntries.push(leaf("xReport", ts("xReport")));
    }
    if (mayCloseShift) {
      listEntries.push(leaf("zReport", ts("zReport")));
    }
    if (canSales || fnbCan(me, PERMISSIONS.TICKETS_LINES)) {
      listEntries.push(leaf("unprintedOrders", t("unprintedOrders")));
    }
    if (hotelMode && HOTEL_READ_IN_HOUSE.some((perm) => fnbCan(me, perm))) {
      listEntries.push(leaf("hotelGuests", t("hotelGuests")));
    }

    if (canAdmin) {
      const dirChildren: Leaf[] = [
        leaf("directoriesMenu", t("dirMenu")),
        leaf("directoriesTables", t("dirTables")),
        leaf("directoriesRoster", t("dirRoster")),
        leaf("directoriesAccess", t("dirAccess")),
      ];
      settingsEntries.push({
        kind: "branch",
        id: "directories",
        label: t("subDirectories"),
        icon: Menu,
        iconClass: BRANCH_TONE.directories,
        children: dirChildren,
      });
      settingsEntries.push(leaf("printers", t("printers")));
      settingsEntries.push(leaf("kitchenDelivery", t("kitchenDelivery")));
      settingsEntries.push(leaf("publicMenu", t("publicMenu")));
      settingsEntries.push(leaf("settings", t("settings")));
    }

    if ((screen === "hall" || screen === "order") && canShowNewModePrintQueue(me, navProfile)) {
      systemEntries.push(leaf("printQueue", t("printQueue")));
    }
    systemEntries.push(leaf("refresh", t("refresh")));
    systemEntries.push(leaf("switchStaff", t("switchStaff")));
    systemEntries.push(leaf("logout", t("logout")));

    const out: Group[] = [];
    const meta = GROUP_HEADER;
    if (salesEntries.length) {
      out.push({ id: "sales", title: t("groupSales"), entries: salesEntries, ...meta.sales });
    }
    if (listEntries.length) {
      out.push({ id: "lists", title: t("groupLists"), entries: listEntries, ...meta.lists });
    }
    if (settingsEntries.length) {
      out.push({ id: "settings", title: t("groupSettings"), entries: settingsEntries, ...meta.settings });
    }
    if (systemEntries.length) {
      out.push({ id: "system", title: t("groupSystem"), entries: systemEntries, ...meta.system });
    }
    return out;
  }, [hotelMode, me, mayCloseShift, navProfile, pendingManagerCount, screen, t, tm, ta, ts]);

  const flyoutBranch = useMemo(() => {
    if (!flyoutId) return null;
    for (const group of groups) {
      for (const entry of group.entries) {
        if (entry.kind === "branch" && entry.id === flyoutId) return entry;
      }
    }
    return null;
  }, [flyoutId, groups]);

  const positionFlyout = useCallback((id: string) => {
    const btn = branchRefs.current[id];
    const panel = panelRef.current;
    if (btn && panel) {
      setFlyoutTop(btn.offsetTop - panel.scrollTop);
    }
  }, []);

  const openFlyout = useCallback(
    (id: string) => {
      setFlyoutId(id);
      setFocusBranchId(id);
      requestAnimationFrame(() => positionFlyout(id));
    },
    [positionFlyout],
  );

  const closeFlyout = useCallback(() => {
    setFlyoutId(null);
  }, []);

  const closeAll = useCallback(() => {
    setOpen(false);
    closeFlyout();
  }, [closeFlyout]);

  useEffect(() => {
    touchModeRef.current =
      typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
  }, []);

  useEffect(() => {
    if (!open) {
      closeFlyout();
      return;
    }
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") closeAll();
    };
    const onClick = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) closeAll();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onClick);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onClick);
    };
  }, [closeAll, open]);

  function runAction(id: NewModeMenuAction) {
    closeAll();
    onAction(id);
  }

  function onMenuKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === "ArrowRight" && focusBranchId) {
      e.preventDefault();
      openFlyout(focusBranchId);
      return;
    }
    if (e.key === "ArrowLeft" && flyoutId) {
      e.preventDefault();
      closeFlyout();
    }
  }

  function renderLeaf(item: Leaf) {
    const Icon = item.icon;
    return (
      <li key={item.id}>
        <button
          type="button"
          className="flex h-11 w-full items-center gap-2 px-3 text-left text-sm font-medium hover:bg-[#F4F6F7]"
          onClick={() => runAction(item.id)}
        >
          <Icon className={`h-4 w-4 shrink-0 ${item.iconClass}`} aria-hidden />
          <span className="min-w-0 flex-1 truncate">{item.label}</span>
          {item.badge ? (
            <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-[#C0392B] px-1 text-xs font-bold text-white">
              {item.badge > 99 ? "99+" : item.badge}
            </span>
          ) : null}
        </button>
      </li>
    );
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        className="flex h-11 w-11 items-center justify-center rounded-lg border border-[#D5DADF] bg-white"
        aria-label={t("aria")}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((v) => !v)}
      >
        <MoreVertical className="h-5 w-5 text-[#34495E]" />
      </button>
      {open ? (
        <div
          ref={menuShellRef}
          className="absolute right-0 top-full z-50 mt-1 flex flex-row-reverse items-start"
          onPointerLeave={() => {
            if (!touchModeRef.current) closeFlyout();
          }}
          onKeyDown={onMenuKeyDown}
        >
          <div
            ref={panelRef}
            className="max-h-[min(70vh,32rem)] w-[19rem] shrink-0 overflow-y-auto rounded-lg border border-[#D5DADF] bg-white py-1 shadow-lg"
            onScroll={() => {
              if (flyoutId) positionFlyout(flyoutId);
            }}
          >
            {groups.map((group) => {
              const HeaderIcon = group.headerIcon;
              return (
                <div key={group.id} className="border-b border-[#EBEDF0] last:border-0">
                  <div className="flex h-10 items-center gap-2 px-2">
                    <span className={`h-6 w-1 shrink-0 rounded-full ${group.accentBar}`} aria-hidden />
                    <HeaderIcon className={`h-4 w-4 shrink-0 ${group.headerIconClass}`} aria-hidden />
                    <span className="text-[0.625rem] font-bold uppercase tracking-wide text-[#5D6D7E]">
                      {group.title}
                    </span>
                  </div>
                  <ul className="list-none pb-1">
                    {group.entries.map((entry) => {
                      if (entry.kind === "leaf") return renderLeaf(entry);
                      const BranchIcon = entry.icon;
                      const active = flyoutId === entry.id;
                      return (
                        <li key={entry.id}>
                          <button
                            ref={(el) => {
                              branchRefs.current[entry.id] = el;
                            }}
                            type="button"
                            className={`flex h-11 w-full items-center gap-2 px-3 text-left text-sm font-medium hover:bg-[#F4F6F7] ${
                              active ? "bg-[#F4F6F7]" : ""
                            }`}
                            aria-expanded={active}
                            onFocus={() => setFocusBranchId(entry.id)}
                            onPointerEnter={() => {
                              if (!touchModeRef.current) openFlyout(entry.id);
                            }}
                            onClick={() => {
                              if (touchModeRef.current) {
                                if (flyoutId === entry.id) closeFlyout();
                                else openFlyout(entry.id);
                              } else {
                                openFlyout(entry.id);
                              }
                            }}
                          >
                            <BranchIcon className={`h-4 w-4 shrink-0 ${entry.iconClass}`} aria-hidden />
                            <span className="min-w-0 flex-1 truncate">{entry.label}</span>
                            <ChevronRight className="h-4 w-4 shrink-0 text-[#95A5A6]" aria-hidden />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
            <div className="border-t border-[#EBEDF0] px-3 py-2 text-[0.625rem] leading-snug text-[#95A5A6]">
              <p>{t("footerDate", { date: new Date().toLocaleDateString("az-AZ") })}</p>
              <p>{t("footerVersion", { version: APP_VERSION })}</p>
            </div>
          </div>
          {flyoutBranch ? (
            <div
              className="mr-0 w-[17.5rem] shrink-0 rounded-lg border border-[#D5DADF] bg-white py-1 shadow-lg"
              style={{ marginTop: flyoutTop }}
              onPointerEnter={() => {
                if (!touchModeRef.current) openFlyout(flyoutBranch.id);
              }}
            >
              <ul className="list-none">{flyoutBranch.children.map((child) => renderLeaf(child))}</ul>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}