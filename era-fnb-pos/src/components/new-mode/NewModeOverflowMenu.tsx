"use client";

import { useEffect, useMemo, useRef, useState, type ComponentType } from "react";
import { useTranslations } from "next-intl";
import {
  ArrowLeftRight,
  Ban,
  Bell,
  ChefHat,
  ChevronDown,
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

type Leaf = { kind: "leaf"; id: NewModeMenuAction; label: string; icon: ComponentType<{ className?: string }>; badge?: number };
type Branch = {
  kind: "branch";
  id: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
  children: Leaf[];
};
type Group = { id: string; title: string; entries: (Leaf | Branch)[] };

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
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({
    sales: true,
    lists: true,
    settings: false,
    system: true,
  });
  const [expandedBranches, setExpandedBranches] = useState<Record<string, boolean>>({});
  const rootRef = useRef<HTMLDivElement>(null);
  const navProfile = navStatus === "ready" ? profile : null;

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
      tableOps.push({ kind: "leaf", id: "moveTable", label: withNeed(t("moveTable"), canMove), icon: ICONS.moveTable });
      tableOps.push({ kind: "leaf", id: "mergeTables", label: withNeed(t("mergeTables"), canMove), icon: ICONS.mergeTables });
      if (canLines) {
        tableOps.push({ kind: "leaf", id: "moveLines", label: t("moveLines"), icon: ICONS.moveLines });
      }
      if (tableOps.length) {
        salesEntries.push({
          kind: "branch",
          id: "tableOps",
          label: t("subTableOps"),
          icon: Table,
          children: tableOps,
        });
      }

      const posOps: Leaf[] = [];
      posOps.push({ kind: "leaf", id: "voidTicket", label: withNeed(t("voidTicket"), canVoid), icon: ICONS.voidTicket });
      posOps.push({
        kind: "leaf",
        id: "ikramZayi",
        label: withNeed(t("ikramZayi"), fnbCan(me, PERMISSIONS.TICKETS_IKRAM)),
        icon: ICONS.ikramZayi,
      });
      posOps.push({ kind: "leaf", id: "discount", label: withNeed(t("discount"), canDiscount), icon: ICONS.discount });
      if (screen === "order") {
        posOps.push({ kind: "leaf", id: "precheck", label: t("precheck"), icon: ICONS.precheck });
      }
      posOps.push({
        kind: "leaf",
        id: "managerRequests",
        label: tm("menu"),
        icon: ICONS.managerRequests,
        badge: pendingManagerCount > 0 ? pendingManagerCount : undefined,
      });
      salesEntries.push({
        kind: "branch",
        id: "posOps",
        label: t("subPosOps"),
        icon: UtensilsCrossed,
        children: posOps,
      });

      const kitchenOps: Leaf[] = [];
      if (canShowNewModeGarson(me, navProfile)) {
        kitchenOps.push({ kind: "leaf", id: "garson", label: t("waiterReadyDishes"), icon: ICONS.garson });
      }
      if (canShowNewModeKds(me, navProfile)) {
        kitchenOps.push({ kind: "leaf", id: "kds", label: t("kitchen"), icon: ICONS.kds });
      }
      if (kitchenOps.length) {
        salesEntries.push({
          kind: "branch",
          id: "kitchenOps",
          label: t("subKitchen"),
          icon: ChefHat,
          children: kitchenOps,
        });
      }

      if (canCloseShift || canSales) {
        salesEntries.push({ kind: "leaf", id: "cashPanel", label: t("cashPanel"), icon: ICONS.cashPanel });
      }
    }

    listEntries.push({ kind: "leaf", id: "openTickets", label: t("openTickets"), icon: ICONS.openTickets });
    if (canSales) {
      listEntries.push({ kind: "leaf", id: "closedTickets", label: t("closedTickets"), icon: ICONS.closedTickets });
      listEntries.push({ kind: "leaf", id: "periodChecks", label: t("periodChecks"), icon: ICONS.periodChecks });
      listEntries.push({ kind: "leaf", id: "dashboard", label: t("dashboard"), icon: ICONS.dashboard });
      listEntries.push({ kind: "leaf", id: "xReport", label: ts("xReport"), icon: ICONS.xReport });
    }
    if (mayCloseShift) {
      listEntries.push({ kind: "leaf", id: "zReport", label: ts("zReport"), icon: ICONS.zReport });
    }
    if (canSales || fnbCan(me, PERMISSIONS.TICKETS_LINES)) {
      listEntries.push({ kind: "leaf", id: "unprintedOrders", label: t("unprintedOrders"), icon: ICONS.unprintedOrders });
    }
    if (hotelMode && HOTEL_READ_IN_HOUSE.some((perm) => fnbCan(me, perm))) {
      listEntries.push({ kind: "leaf", id: "hotelGuests", label: t("hotelGuests"), icon: ICONS.hotelGuests });
    }

    if (canAdmin) {
      const dirChildren: Leaf[] = [
        { kind: "leaf", id: "directoriesMenu", label: t("dirMenu"), icon: ICONS.directoriesMenu },
        { kind: "leaf", id: "directoriesTables", label: t("dirTables"), icon: ICONS.directoriesTables },
        { kind: "leaf", id: "directoriesRoster", label: t("dirRoster"), icon: ICONS.directoriesRoster },
        { kind: "leaf", id: "directoriesAccess", label: t("dirAccess"), icon: ICONS.directoriesAccess },
      ];
      settingsEntries.push({
        kind: "branch",
        id: "directories",
        label: t("subDirectories"),
        icon: Menu,
        children: dirChildren,
      });
      settingsEntries.push({ kind: "leaf", id: "printers", label: t("printers"), icon: ICONS.printers });
      settingsEntries.push({ kind: "leaf", id: "kitchenDelivery", label: t("kitchenDelivery"), icon: ICONS.kitchenDelivery });
      settingsEntries.push({ kind: "leaf", id: "publicMenu", label: t("publicMenu"), icon: ICONS.publicMenu });
      settingsEntries.push({ kind: "leaf", id: "settings", label: t("settings"), icon: ICONS.settings });
    }

    if ((screen === "hall" || screen === "order") && canShowNewModePrintQueue(me, navProfile)) {
      systemEntries.push({ kind: "leaf", id: "printQueue", label: t("printQueue"), icon: ICONS.printQueue });
    }
    systemEntries.push({ kind: "leaf", id: "refresh", label: t("refresh"), icon: ICONS.refresh });
    systemEntries.push({ kind: "leaf", id: "switchStaff", label: t("switchStaff"), icon: ICONS.switchStaff });
    systemEntries.push({ kind: "leaf", id: "logout", label: t("logout"), icon: ICONS.logout });

    const out: Group[] = [];
    if (salesEntries.length) out.push({ id: "sales", title: t("groupSales"), entries: salesEntries });
    if (listEntries.length) out.push({ id: "lists", title: t("groupLists"), entries: listEntries });
    if (settingsEntries.length) out.push({ id: "settings", title: t("groupSettings"), entries: settingsEntries });
    if (systemEntries.length) out.push({ id: "system", title: t("groupSystem"), entries: systemEntries });
    return out;
  }, [hotelMode, me, mayCloseShift, navProfile, pendingManagerCount, screen, t, tm, ta, ts]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onClick = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onClick);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onClick);
    };
  }, [open]);

  function runAction(id: NewModeMenuAction) {
    setOpen(false);
    onAction(id);
  }

  function toggleGroup(id: string) {
    setExpandedGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  function toggleBranch(id: string) {
    setExpandedBranches((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  function renderLeaf(item: Leaf, indent = false) {
    const Icon = item.icon;
    return (
      <li key={item.id}>
        <button
          type="button"
          className={`flex h-11 w-full items-center gap-2 ${indent ? "pl-8 pr-3" : "px-3"} text-left text-sm font-medium hover:bg-[#F4F6F7]`}
          onClick={() => runAction(item.id)}
        >
          <Icon className="h-4 w-4 shrink-0 text-[#7F8C8D]" aria-hidden />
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
        onClick={() => setOpen((v) => !v)}
      >
        <MoreVertical className="h-5 w-5 text-[#34495E]" />
      </button>
      {open ? (
        <div className="absolute right-0 top-full z-50 mt-1 max-h-[min(70vh,32rem)] w-[19rem] overflow-y-auto rounded-lg border border-[#D5DADF] bg-white py-1 shadow-lg">
          {groups.map((group) => {
            const expanded = expandedGroups[group.id] !== false;
            return (
              <div key={group.id} className="border-b border-[#EBEDF0] last:border-0">
                <button
                  type="button"
                  className="flex h-10 w-full items-center gap-2 px-3 text-left text-[0.625rem] font-bold uppercase tracking-wide text-[#7F8C8D] hover:bg-[#F8F9FA]"
                  onClick={() => toggleGroup(group.id)}
                >
                  {expanded ? (
                    <ChevronDown className="h-3.5 w-3.5 shrink-0" aria-hidden />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden />
                  )}
                  {group.title}
                </button>
                {expanded ? (
                  <ul className="list-none pb-1 pt-0">
                    {group.entries.map((entry) => {
                      if (entry.kind === "leaf") return renderLeaf(entry);
                      const branchOpen = expandedBranches[entry.id] === true;
                      const BranchIcon = entry.icon;
                      return (
                        <li key={entry.id}>
                          <button
                            type="button"
                            className="flex h-11 w-full items-center gap-2 px-3 text-left text-sm font-medium hover:bg-[#F4F6F7]"
                            onClick={() => toggleBranch(entry.id)}
                          >
                            <BranchIcon className="h-4 w-4 shrink-0 text-[#7F8C8D]" aria-hidden />
                            <span className="min-w-0 flex-1 truncate">{entry.label}</span>
                            {branchOpen ? (
                              <ChevronDown className="h-4 w-4 shrink-0 text-[#95A5A6]" aria-hidden />
                            ) : (
                              <ChevronRight className="h-4 w-4 shrink-0 text-[#95A5A6]" aria-hidden />
                            )}
                          </button>
                          {branchOpen ? (
                            <ul className="list-none pb-1">{entry.children.map((child) => renderLeaf(child, true))}</ul>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                ) : null}
              </div>
            );
          })}
          <p className="px-3 py-2 text-[0.625rem] text-[#95A5A6]">
            {t("footerDate", { date: new Date().toLocaleDateString("az-AZ") })}
          </p>
        </div>
      ) : null}
    </div>
  );
}