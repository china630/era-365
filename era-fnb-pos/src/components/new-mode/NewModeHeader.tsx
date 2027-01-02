"use client";

import { useTranslations } from "next-intl";
import { ShoppingBag, User } from "lucide-react";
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
import { MODAL_INPUT_CLASS } from "@/lib/design-system";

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
  hallSearchQuery: string;
  onHallSearchQuery: (q: string) => void;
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

const HEADER_SEARCH_WRAP =
  "pointer-events-auto w-full max-w-[17.5rem] min-w-[10rem] px-2 sm:max-w-[19rem]";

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
  hallSearchQuery,
  onHallSearchQuery,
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
  const tElektra = useTranslations("elektra");
  const canOpenShiftPanel = mayCloseShift || maySales;

  return (
    <header className="relative flex h-14 shrink-0 items-center gap-1 border-b border-[#D5DADF] bg-white px-2 sm:px-3">
      <div className="z-10 flex min-w-0 shrink-0 items-center gap-1.5 sm:gap-2">
        {screen === "order" && onBackHall ? (
          <button
            type="button"
            className="h-9 shrink-0 rounded-lg bg-[#2980B9] px-2 text-xs font-semibold text-white"
            onClick={onBackHall}
          >
            {t("backHall")}
          </button>
        ) : null}
        <span className="shrink-0 text-sm font-semibold text-[#2980B9] sm:text-base">{t("brand")}</span>
        {staffName ? (
          <span
            className="inline-flex max-w-[7rem] shrink-0 items-center gap-1 truncate rounded-full bg-[#F4F6F7] px-2 py-1 text-[0.6875rem] font-semibold text-[#34495E] sm:max-w-[9rem] sm:text-xs"
            title={staffName}
          >
            <User className="h-3.5 w-3.5 shrink-0 text-[#7F8C8D]" aria-hidden />
            <span className="truncate">{staffName}</span>
          </span>
        ) : null}
        {pinSession ? (
          <PinOutletSwitch
            id="era-fnb-header-outlet-slot"
            className="max-w-[6.5rem] truncate text-[0.6875rem] font-semibold sm:max-w-[8rem] sm:text-xs"
            beforeOpen={onBeforePinOutletSwitch}
          />
        ) : (
          <button
            type="button"
            className="max-w-[6.5rem] truncate rounded-full bg-[#EAF3FB] px-2 py-1 text-[0.6875rem] font-semibold text-[#2980B9] sm:max-w-[8rem] sm:text-xs"
            onClick={() => {
              window.location.href = "/select-outlet";
            }}
          >
            {outletName || t("pickOutlet")}
          </button>
        )}
      </div>

      <div
        className="pointer-events-none absolute inset-0 flex items-center justify-center"
        aria-hidden={false}
      >
        <div className={HEADER_SEARCH_WRAP}>
          {screen === "hall" ? (
            <input
              className={`${MODAL_INPUT_CLASS} h-9 w-full text-sm`}
              type="search"
              value={hallSearchQuery}
              onChange={(e) => onHallSearchQuery(e.target.value)}
              placeholder={tElektra("searchTable")}
              aria-label={tElektra("searchTable")}
            />
          ) : (
            <NewModeDishSearch
              dishes={dishes}
              centered
              orderMode
              onFilterOrder={onOrderSearch}
              onPick={onDishPick}
            />
          )}
        </div>
      </div>

      <div className="z-10 ml-auto flex shrink-0 items-center gap-1 sm:gap-1.5">
        <NewModeShiftBar
          canOpenShiftPanel={canOpenShiftPanel}
          mayClose={mayCloseShift}
          maySales={maySales}
          onShiftChange={onShiftRefresh}
        />
        <OfflineStatusChip />
        <NewModeClock />
        {screen === "hall" ? (
          <button
            type="button"
            className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg bg-[#27AE60] px-2 text-[0.6875rem] font-semibold text-white sm:px-2.5 sm:text-xs"
            onClick={onSiparis}
            title={t("siparisOpen")}
          >
            <ShoppingBag className="h-4 w-4 shrink-0" aria-hidden />
            <span className="hidden sm:inline">{t("siparisOpen")}</span>
          </button>
        ) : (
          <button
            type="button"
            className="hidden h-9 shrink-0 items-center gap-1 rounded-lg bg-[#27AE60] px-2.5 text-xs font-semibold text-white disabled:opacity-40 md:inline-flex"
            disabled={newLinesCount < 1}
            onClick={onSiparis}
            title={t("siparisFire", { count: newLinesCount })}
          >
            <ShoppingBag className="h-4 w-4" aria-hidden />
            {t("siparisFire", { count: newLinesCount })}
          </button>
        )}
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