import { Minus, Plus, Trash2 } from "lucide-react";
import type { Ticket, TicketLine } from "../bindings/types";
import { Button, Check, Input } from "../ui/primitives";
import { QTY_BTN_CLASS } from "../ui/tokens";

export function CheckLines({
  ticket,
  tr,
  selectable,
  selectedIds,
  onToggle,
  onPlus,
  onMinus,
  onVoid,
  onDiscount,
  discountValue,
  onDiscountChange,
}: {
  ticket: Ticket;
  tr: (key: string) => string;
  selectable?: boolean;
  selectedIds?: string[];
  onToggle?: (lineId: string) => void;
  onPlus?: (line: TicketLine) => void;
  onMinus?: (line: TicketLine) => void;
  onVoid?: (line: TicketLine) => void;
  onDiscount?: () => void;
  discountValue?: string;
  onDiscountChange?: (value: string) => void;
}) {
  const live = ticket.lines.filter((line) => line.kitchenStatus !== "VOID");
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto">
        {live.map((line) => (
          <div key={line.id} className="flex items-center gap-2 border-b border-[#D5DADF] py-2">
            {selectable ? (
              <Check
                label={line.description}
                checked={(selectedIds ?? []).includes(line.id)}
                onChange={() => onToggle?.(line.id)}
              />
            ) : null}
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-semibold text-[#34495E]">{`${line.qty} ${line.description} ${line.kitchenStatus}`}</p>
              <p className="text-[11px] text-[#7F8C8D]">{line.unitPriceAzn.toFixed(2)}</p>
            </div>
            {onMinus ? (
              <button type="button" className={QTY_BTN_CLASS} aria-label={tr("ticket.minus")} onClick={() => onMinus(line)}>
                <Minus className="h-5 w-5" />
              </button>
            ) : null}
            {onPlus ? (
              <button type="button" className={QTY_BTN_CLASS} aria-label={tr("ticket.plus")} onClick={() => onPlus(line)}>
                <Plus className="h-5 w-5" />
              </button>
            ) : null}
            {onVoid ? (
              <button type="button" className={QTY_BTN_CLASS} aria-label={tr("ticket.void")} onClick={() => onVoid(line)}>
                <Trash2 className="h-5 w-5" />
              </button>
            ) : null}
          </div>
        ))}
      </div>
      {onDiscountChange ? (
        <div className="mt-2 flex items-end gap-2">
          <label className="flex-1 text-[13px] font-semibold">
            {tr("ticket.discount")}
            <Input aria-label={tr("ticket.discount")} value={discountValue ?? ""} onChange={(e) => onDiscountChange(e.target.value)} />
          </label>
          {onDiscount ? (
            <Button kind="secondary" onClick={onDiscount}>
              %
            </Button>
          ) : null}
        </div>
      ) : null}
      <p className="mt-3 text-xl font-semibold tabular-nums text-[#34495E]">{`${tr("ticket.total")}: ${ticket.totalAzn.toFixed(2)}`}</p>
    </div>
  );
}
