"use client";

import OfflineStatusChip from "@/components/OfflineStatusChip";
import NewModeClock from "@/components/new-mode/NewModeClock";
import NewModeShiftBar from "@/components/new-mode/NewModeShiftBar";

type Props = {
  canOpenShiftPanel: boolean;
  mayClose: boolean;
  maySales: boolean;
  onShiftRefresh?: () => void;
};

export default function NewModeStatusRail({ canOpenShiftPanel, mayClose, maySales, onShiftRefresh }: Props) {
  return (
    <div className="flex shrink-0 items-center gap-2 border-l border-[#D5DADF] pl-3">
      <NewModeShiftBar
        canOpenShiftPanel={canOpenShiftPanel}
        mayClose={mayClose}
        maySales={maySales}
        onShiftChange={onShiftRefresh}
      />
      <OfflineStatusChip />
      <NewModeClock showInFooter />
    </div>
  );
}