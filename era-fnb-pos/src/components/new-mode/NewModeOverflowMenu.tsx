"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { MoreVertical } from "lucide-react";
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
  | "managerRequests";

type Props = {
  me: { role?: string; permissions?: string[]; pin?: boolean } | null;
  hotelMode: boolean;
  screen: "hall" | "order";
  pendingManagerCount?: number;
  onAction: (action: NewModeMenuAction) => void;
};

type Item = { id: NewModeMenuAction; label: string; badge?: number };

type Group = { title: string; items: Item[] };

export default function NewModeOverflowMenu({
  me,
  hotelMode,
  screen,
  pendingManagerCount = 0,
  onAction,
}: Props) {
  const t = useTranslations("newMode.menu");
  const tm = useTranslations("newMode.managerRequests");
  const ta = useTranslations("newMode.approval");
  const { profile, status: navStatus } = useOpsNavProfile();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const navProfile = navStatus === "ready" ? profile : null;

  const groups = useMemo(() => {
    const sales: Item[] = [];
    const lists: Item[] = [];
    const settings: Item[] = [];
    const system: Item[] = [];

    const canMove = fnbCan(me, PERMISSIONS.TICKETS_MOVE);
    const canLines = fnbCan(me, PERMISSIONS.TICKETS_LINES);
    const canVoid = fnbCan(me, PERMISSIONS.TICKETS_VOID);
    const canDiscount = fnbCan(me, PERMISSIONS.TICKETS_DISCOUNT);
    const canSales = fnbCan(me, PERMISSIONS.SCREEN_SALES);
    const canCloseShift = fnbCan(me, PERMISSIONS.SHIFTS_CLOSE);
    const canAdmin = fnbCan(me, PERMISSIONS.SCREEN_ADMIN_SETTINGS);

    if (screen === "hall" || screen === "order") {
      const needs = ta("needsConfirmation");
      const withNeed = (label: string, allowed: boolean) =>
        allowed ? label : `${label} · ${needs}`;
      if (canMove || !canMove) sales.push({ id: "moveTable", label: withNeed(t("moveTable"), canMove) });
      if (canMove || !canMove) sales.push({ id: "mergeTables", label: withNeed(t("mergeTables"), canMove) });
      if (canLines) sales.push({ id: "moveLines", label: t("moveLines") });
      sales.push({ id: "voidTicket", label: withNeed(t("voidTicket"), canVoid) });
      sales.push({ id: "ikramZayi", label: withNeed(t("ikramZayi"), fnbCan(me, PERMISSIONS.TICKETS_IKRAM)) });
      sales.push({ id: "discount", label: withNeed(t("discount"), canDiscount) });
    }
    if (screen === "hall" || screen === "order") {
      sales.push({
        id: "managerRequests",
        label: tm("menu"),
        badge: pendingManagerCount > 0 ? pendingManagerCount : undefined,
      });
    }
    if (screen === "order") {
      sales.push({ id: "precheck", label: t("precheck") });
    }
    if (screen === "hall" || screen === "order") {
      if (canShowNewModeGarson(me, navProfile)) {
        sales.push({ id: "garson", label: t("waiterReadyDishes") });
      }
      if (canShowNewModeKds(me, navProfile)) {
        sales.push({ id: "kds", label: t("kitchen") });
      }
    }

    lists.push({ id: "openTickets", label: t("openTickets") });
    if (canSales) lists.push({ id: "closedTickets", label: t("closedTickets") });
    if (canSales) lists.push({ id: "periodChecks", label: t("periodChecks") });
    if (canSales) lists.push({ id: "dashboard", label: t("dashboard") });
    if (
      canSales ||
      fnbCan(me, PERMISSIONS.TICKETS_LINES)
    ) {
      lists.push({ id: "unprintedOrders", label: t("unprintedOrders") });
    }

    if (hotelMode && HOTEL_READ_IN_HOUSE.some((perm) => fnbCan(me, perm))) {
      lists.push({ id: "hotelGuests", label: t("hotelGuests") });
    }

    if (canCloseShift || canSales) {
      sales.push({ id: "cashPanel", label: t("cashPanel") });
    }

    if (canAdmin) {
      settings.push({ id: "directoriesMenu", label: t("dirMenu") });
      settings.push({ id: "directoriesTables", label: t("dirTables") });
      settings.push({ id: "directoriesRoster", label: t("dirRoster") });
      settings.push({ id: "directoriesAccess", label: t("dirAccess") });
      settings.push({ id: "printers", label: t("printers") });
      settings.push({ id: "kitchenDelivery", label: t("kitchenDelivery") });
      settings.push({ id: "publicMenu", label: t("publicMenu") });
      settings.push({ id: "settings", label: t("settings") });
    }

    if ((screen === "hall" || screen === "order") && canShowNewModePrintQueue(me, navProfile)) {
      system.push({ id: "printQueue", label: t("printQueue") });
    }
    system.push({ id: "refresh", label: t("refresh") });
    system.push({ id: "switchStaff", label: t("switchStaff") });
    system.push({ id: "logout", label: t("logout") });

    const out: Group[] = [];
    if (sales.length) out.push({ title: t("groupSales"), items: sales });
    if (lists.length) out.push({ title: t("groupLists"), items: lists });
    if (settings.length) out.push({ title: t("groupSettings"), items: settings });
    if (system.length) out.push({ title: t("groupSystem"), items: system });
    return out;
  }, [hotelMode, me, navProfile, pendingManagerCount, screen, t, tm]);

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
        <div className="absolute right-0 top-full z-50 mt-1 max-h-[min(70vh,28rem)] w-[17.5rem] overflow-y-auto rounded-lg border border-[#D5DADF] bg-white py-2 shadow-lg">
          {groups.map((group) => (
            <div key={group.title} className="border-b border-[#EBEDF0] px-2 pb-2 last:border-0">
              <p className="px-2 py-1 text-[0.625rem] font-bold uppercase tracking-wide text-[#7F8C8D]">
                {group.title}
              </p>
              <ul className="list-none p-0">
                {group.items.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      className="flex h-11 w-full items-center justify-between gap-2 px-3 text-left text-sm font-medium hover:bg-[#F4F6F7]"
                      onClick={() => {
                        setOpen(false);
                        onAction(item.id);
                      }}
                    >
                      <span>{item.label}</span>
                      {item.badge ? (
                        <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#C0392B] px-1 text-xs font-bold text-white">
                          {item.badge > 99 ? "99+" : item.badge}
                        </span>
                      ) : null}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <p className="px-3 pt-2 text-[0.625rem] text-[#95A5A6]">{t("footerDate", { date: new Date().toLocaleDateString("az-AZ") })}</p>
        </div>
      ) : null}
    </div>
  );
}