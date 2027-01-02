"use client";

import { useTranslations } from "next-intl";
import { ShoppingBag } from "lucide-react";
import OfflineStatusChip from "@/components/OfflineStatusChip";
import NewModeClock from "@/components/new-mode/NewModeClock";
import NewModeDishSearch from "@/components/new-mode/NewModeDishSearch";
import type { DishSearchRow } from "@/lib/new-mode/dish-search";
import NewModeLocaleButton from "@/components/new-mode/NewModeLocaleButton";
import PinOutletSwitch from "@/components/PinOutletSwitch";
import NewModeOverflowMenu, { type NewModeMenuAction } from "@/components/new-mode/NewModeOverflowMenu";
import NewModeNotificationBell from "@/components/new-mode/NewModeNotificationBell";
import NewModeShiftBar from "@/components/new-mode/NewModeShiftBar";
import NewModePrinterStatus from "@/components/new-mode/NewModePrinterStatus";

export type { DishSearchRow };

type Props = {
  staffName: string;
  outletName: string;
  outletId?: string;
  pinSession: boolean;
  screen: "hall" | "order";
  me: { role?: string; permissions?: string[]; pin?: boolean } | null;
  hotelMode: boolean;
  mayCloseShift: boolean;
  maySales: boolean;
  dishes: DishSearchRow[];
  orderSearchQuery: string;
  newLinesCount: number;
  onBackHall?: () => void;
  onOrderSearch: (q: string) => void;
  onDishPick: (dish: DishSearchRow) => void;
  onSiparis: () => void;
  onMenuAction: (action: NewModeMenuAction) => void;
  onShiftRefresh?: () => void;
  /** Order screen: unsent-kitchen prompt before PIN outlet switch; return false to cancel. */
  onBeforePinOutletSwitch?: () => Promise<boolean>;
  pendingManagerCount?: number;
  onNotificationNavigate?: (href: string) => void;
};

export default function NewModeHeader({
  staffName,
  outletName,
  outletId,
  pinSession,
  screen,
  me,
  hotelMode,
  mayCloseShift,
  maySales,
  dishes,
  orderSearchQuery,
  newLinesCount,
  onBackHall,
  onOrderSearch,
  onDishPick,
  onSiparis,
  onMenuAction,
  onShiftRefresh,
  onBeforePinOutletSwitch,
  pendingManagerCount,
  onNotificationNavigate,
}: Props) {
  const t = useTranslations("newMode.header");
  const canOpenShiftPanel = mayCloseShift || maySales;

  return (
    <header className="flex h-14 shrink-0 items-center gap-2 border-b border-[#D5DADF] bg-white px-3">
      <div className="flex min-w-0 items-center gap-2">
        {screen === "order" && onBackHall ? (
          <button
            type="button"
            className="h-9 shrink-0 rounded-lg bg-[#2980B9] px-2 text-xs font-semibold text-white"
            onClick={onBackHall}
          >
            {t("backHall")}
          </button>
        ) : null}
        <span className="shrink-0 text-base font-semibold text-[#2980B9]">{t("brand")}</span>
        {pinSession ? (
          <PinOutletSwitch
            id="era-fnb-header-outlet-slot"
            className="max-w-[9rem] truncate text-xs font-semibold"
            beforeOpen={onBeforePinOutletSwitch}
          />
        ) : (
          <button
            type="button"
            className="max-w-[9rem] truncate rounded-full bg-[#EAF3FB] px-2.5 py-1 text-xs font-semibold text-[#2980B9]"
            onClick={() => {
              window.location.href = "/select-outlet";
            }}
          >
            {outletName || t("pickOutlet")}
          </button>
        )}
      </div>

      {screen === "order" ? (
        <NewModeDishSearch
          dishes={dishes}
          compact
          orderMode
          onFilterOrder={onOrderSearch}
          onPick={onDishPick}
        />
      ) : null}

      {screen === "hall" ? (
        <button
          type="button"
          className="ml-2 inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg bg-[#27AE60] px-3 text-xs font-semibold text-white"
          onClick={onSiparis}
        >
          <ShoppingBag className="h-4 w-4" aria-hidden />
          {t("siparisOpen")}
        </button>
      ) : null}

      {screen === "order" ? (
        <button
          type="button"
          className="hidden h-10 shrink-0 rounded-lg bg-[#27AE60] px-3 text-xs font-semibold text-white disabled:opacity-40 md:inline-flex"
          disabled={newLinesCount < 1}
          onClick={onSiparis}
        >
          {t("siparisFire", { count: newLinesCount })}
        </button>
      ) : null}

      <div className="ml-auto flex shrink-0 items-center gap-1.5">
        <NewModeShiftBar
          canOpenShiftPanel={canOpenShiftPanel}
          mayClose={mayCloseShift}
          maySales={maySales}
          onShiftChange={onShiftRefresh}
        />
        <OfflineStatusChip />
        <NewModeClock />
        {staffName ? (
          <span
            className="hidden max-w-[9rem] truncate rounded-full bg-[#F4F6F7] px-2.5 py-1 text-xs font-semibold text-[#34495E] lg:inline"
            title={staffName}
          >
            {staffName}
          </span>
        ) : null}
        <NewModeNotificationBell outletId={outletId} onNavigate={onNotificationNavigate} />
        <NewModePrinterStatus me={me} onOpenQueue={() => onMenuAction("printQueue")} />
        <NewModeLocaleButton ariaLabel={t("language")} />
        <NewModeOverflowMenu
          me={me}
          hotelMode={hotelMode}
          screen={screen}
          mayCloseShift={mayCloseShift}
          maySales={maySales}
          pendingManagerCount={pendingManagerCount}
          onAction={onMenuAction}
        />
      </div>
    </header>
  );
}