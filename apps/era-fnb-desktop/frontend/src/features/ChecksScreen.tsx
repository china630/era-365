import type { FloorView, Ticket } from "../bindings/types";
import { bakuTimeLabel } from "../ui/baku";
import { Card, Input, Select } from "../ui/primitives";
import { CARD_CLASS } from "../ui/tokens";
import { CheckLines } from "./CheckLines";

export function ChecksScreen({
  floor,
  search,
  hall,
  waiter,
  status,
  selected,
  searchRef,
  tr,
  onSearch,
  onHall,
  onWaiter,
  onStatus,
  onOpen,
}: {
  floor: FloorView;
  search: string;
  hall: string;
  waiter: string;
  status: string;
  selected: Ticket | null;
  searchRef: (node: HTMLInputElement | null) => void;
  tr: (key: string) => string;
  onSearch: (value: string) => void;
  onHall: (value: string) => void;
  onWaiter: (value: string) => void;
  onStatus: (value: string) => void;
  onOpen: (ticket: Ticket) => void;
}) {
  const rows = floor.tickets.filter((ticket) => {
    if (ticket.status !== "OPEN") return false;
    if (hall && ticket.hallId !== hall) return false;
    if (waiter && ticket.waiter !== waiter) return false;
    if (status === "PRECHECK" && !ticket.precheck) return false;
    if (status === "OCCUPIED" && ticket.precheck) return false;
    if (search && !`${ticket.tableCode} ${ticket.waiter}`.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });
  return (
    <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[20rem_minmax(0,1fr)]">
      <Card className="flex min-h-0 flex-col gap-2 overflow-hidden p-3">
        <Input
          ref={searchRef}
          aria-label={tr("checks.search")}
          placeholder={tr("checks.search")}
          value={search}
          onChange={(e) => onSearch(e.target.value)}
        />
        <Select aria-label={tr("checks.hall")} value={hall} onChange={(e) => onHall(e.target.value)}>
          <option value="">{tr("checks.all")}</option>
          {floor.halls.map((row) => (
            <option key={row.id} value={row.id}>
              {row.name}
            </option>
          ))}
        </Select>
        <Select aria-label={tr("checks.waiter")} value={waiter} onChange={(e) => onWaiter(e.target.value)}>
          <option value="">{tr("checks.all")}</option>
          {[...new Set(floor.tickets.map((row) => row.waiter).filter(Boolean))].map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </Select>
        <Select aria-label={tr("checks.status")} value={status} onChange={(e) => onStatus(e.target.value)}>
          <option value="">{tr("checks.all")}</option>
          <option value="OCCUPIED">{tr("table.OCCUPIED")}</option>
          <option value="PRECHECK">{tr("table.PRECHECK")}</option>
        </Select>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {rows.map((ticket) => (
            <button
              key={ticket.id}
              type="button"
              className={`${CARD_CLASS} mb-2 flex w-full flex-col p-3 text-left hover:border-[#2980B9]`}
              onClick={() => onOpen(ticket)}
            >
              <span className="font-semibold">{ticket.tableCode || tr("ticket.quick")}</span>
              <span className="text-[11px] text-[#7F8C8D]">{`${ticket.waiter} · ${bakuTimeLabel(ticket.openedAt)}`}</span>
              <span className="mt-1 font-semibold tabular-nums">{ticket.totalAzn.toFixed(2)}</span>
            </button>
          ))}
        </div>
      </Card>
      <Card className="flex min-h-0 flex-col p-4">
        {selected ? (
          <>
            {selected.guestName ? <p className="mb-2 rounded-lg bg-[#EAF3FB] px-2 py-1 text-[13px]">{selected.guestName}</p> : null}
            <CheckLines ticket={selected} tr={tr} selectable />
          </>
        ) : (
          <p className="text-[#7F8C8D]">{tr("hall.emptyCheck")}</p>
        )}
      </Card>
    </div>
  );
}
