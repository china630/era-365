import { useEffect, useState } from "react";
import type { DesktopApi, ShiftView, Snapshot } from "../bindings/types";
import { Button, Card } from "../ui/primitives";

export function ShiftStrip({
  api,
  snap,
  tr,
  onOpenShift,
}: {
  api: DesktopApi;
  snap: Snapshot;
  tr: (key: string) => string;
  onOpenShift: () => void;
}) {
  const [shift, setShift] = useState<ShiftView | null>(null);
  useEffect(() => {
    void api.getShift().then(setShift).catch(() => setShift(null));
  }, [api, snap.outbox, snap.offline]);
  const figures = [
    [tr("shift.expected"), shift?.expected ?? 0],
    [tr("shift.cashSales"), shift?.cashSales ?? 0],
    [tr("shift.cashIn"), shift?.cashInTotal ?? 0],
    [tr("shift.cashOut"), shift?.dropsTotal ?? 0],
    [tr("shift.sales"), shift?.salesTotal ?? 0],
  ] as const;
  return (
    <Card className="flex flex-wrap items-center gap-3 px-3 py-2">
      <span className="text-[13px] font-semibold">{snap.outletName || tr("status.shift")}</span>
      {figures.map(([label, value]) => (
        <div key={label} className="min-w-[4.5rem]">
          <p className="text-[11px] text-[#7F8C8D]">{label}</p>
          <p className="font-semibold tabular-nums">{Number(value).toFixed(2)}</p>
        </div>
      ))}
      <Button kind="secondary" className="min-h-8 h-8" onClick={onOpenShift}>
        {tr("shift.open")}
      </Button>
      <Button kind="secondary" className="min-h-8 h-8" onClick={() => void api.printXReport(false)}>
        {tr("shift.xReport")}
      </Button>
      <Button kind="secondary" className="min-h-8 h-8" onClick={onOpenShift}>
        {tr("shift.cashOut")}
      </Button>
      <Button kind="secondary" className="min-h-8 h-8" onClick={onOpenShift}>
        {tr("shift.zReport")}
      </Button>
    </Card>
  );
}
