import { useMemo, useState, type ReactNode } from "react";
import { Ban } from "lucide-react";
import type { CatalogItem, FloorView, Snapshot, TableView, Ticket } from "../bindings/types";
import { bakuTimeLabel } from "../ui/baku";
import { Button, Card, Input } from "../ui/primitives";
import { CARD_SHELL_CLASS } from "../ui/tokens";
import { CheckLines } from "./CheckLines";
import { ModifierPickerModal } from "./ModifierPickerModal";
import { PaymentPanel } from "./PaymentPanel";
import type { DesktopApi } from "../bindings/types";

export function HallScreen({
  api,
  snap,
  floor,
  ticket,
  shiftStrip,
  tr,
  paying,
  onOpenTable,
  onTakeaway,
  onAdd,
  onFire,
  onVoid,
  onDiscount,
  onPrecheck,
  onMove,
  onMerge,
  onPay,
  onPaid,
  onUnbound,
  onReprintKitchen,
}: {
  api: DesktopApi;
  snap: Snapshot;
  floor: FloorView;
  ticket: Ticket | null;
  shiftStrip: ReactNode;
  tr: (key: string) => string;
  paying: boolean;
  onOpenTable: (table: TableView) => Promise<void>;
  onTakeaway: () => Promise<void>;
  onAdd: (item: CatalogItem, qty: number, mods: { modifierId: string; name: string; priceDeltaAzn: number; qty: number }[], notes: string, seat: number, course: number, portion: number) => Promise<void>;
  onFire: (course: number) => Promise<void>;
  onVoid: (lineId: string, reason: string) => Promise<void>;
  onDiscount: (percent: number) => Promise<void>;
  onPrecheck: () => Promise<void>;
  onMove: (tableId: string) => Promise<void>;
  onMerge: (sourceId: string) => Promise<void>;
  onPay: () => void;
  onPaid: () => Promise<void>;
  onUnbound: () => void;
  onReprintKitchen?: () => Promise<void>;
}) {
  const [hall, setHall] = useState("");
  const [scope, setScope] = useState<"all" | "mine" | "open">("all");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState(floor.catalog.categories[0]?.id ?? "");
  const [picked, setPicked] = useState<CatalogItem | null>(null);
  const [reason, setReason] = useState("");
  const [discount, setDiscount] = useState(String(ticket?.discountPercent ?? 0));
  const [transfer, setTransfer] = useState(false);
  const [error, setError] = useState("");
  const hotel = snap.fiscal === "VIA_HOTEL_HUB";
  const canPay = (snap.permissions ?? []).includes("api:tickets.pay") || snap.profile === "MANAGER" || snap.profile === "CASHIER";

  const occupiedIn = (hallId: string) =>
    floor.tables.filter((table) => (!hallId || table.hallId === hallId) && table.ticketId).length;

  const tables = floor.tables.filter((table) => {
    if (hall && table.hallId !== hall) return false;
    if (scope === "open" && !table.ticketId) return false;
    if (scope === "mine" && table.ticketId && table.waiter && table.waiter !== "Ali") return false;
    return true;
  });

  const items = useMemo(() => {
    const needle = query.toLowerCase();
    if (needle) {
      return floor.catalog.categories.flatMap((row) => row.items).filter((item) => item.name.toLowerCase().includes(needle));
    }
    return floor.catalog.categories.find((row) => row.id === category)?.items ?? [];
  }, [floor, category, query]);

  const ticketTotal = (table: TableView) => floor.tickets.find((row) => row.id === table.ticketId)?.totalAzn;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      {shiftStrip}
      <div className="grid min-h-0 flex-1 items-stretch gap-3 lg:grid-cols-[16rem_minmax(0,1fr)_24rem]">
        <div className="flex min-h-0 flex-col gap-2 overflow-hidden">
          <Button kind="success" className="w-full" onClick={() => void onTakeaway()}>
            {hotel ? tr("hall.walkIn") : tr("hall.takeaway")}
          </Button>
          {hotel ? (
            <Button kind="secondary" className="w-full" disabled title={tr("hall.banquetSoon")}>
              {tr("hall.banquet")}
            </Button>
          ) : null}
          <div className="flex flex-wrap gap-1">
            <button
              type="button"
              className={`inline-flex h-8 items-center rounded-full px-2.5 text-xs font-semibold ${hall === "" ? "bg-[#2980B9] text-white" : "bg-white text-[#34495E] ring-1 ring-[#D5DADF]"}`}
              onClick={() => setHall("")}
            >
              {tr("hall.allZones")}
            </button>
            {floor.halls.map((row) => {
              const count = occupiedIn(row.id);
              const selected = hall === row.id;
              return (
                <button
                  key={row.id}
                  type="button"
                  className={`inline-flex h-8 max-w-[11rem] items-center gap-1 rounded-full px-2.5 text-xs font-semibold ${selected ? "bg-[#2980B9] text-white" : "bg-white text-[#34495E] ring-1 ring-[#D5DADF]"}`}
                  onClick={() => setHall(row.id)}
                >
                  <span className="truncate">{row.name}</span>
                  {count > 0 ? (
                    <span className={`inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-bold ${selected ? "bg-white text-[#2980B9]" : "bg-[#2980B9] text-white"}`}>
                      {count}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap gap-2">
            {(["all", "mine", "open"] as const).map((key) => (
              <button
                key={key}
                type="button"
                className={`rounded border px-2 py-1 text-xs ${scope === key ? "bg-[#2980B9] text-white" : "border-[#D5DADF] bg-white"}`}
                onClick={() => setScope(key)}
              >
                {key === "all" ? tr("hall.scopeAll") : key === "mine" ? tr("hall.scopeMine") : tr("hall.scopeOpen")}
              </button>
            ))}
          </div>
          <div className="grid min-h-0 flex-1 auto-rows-max content-start grid-cols-1 gap-2 overflow-y-auto">
            {tables.map((table) => {
              const occupied = Boolean(table.ticketId);
              const total = ticketTotal(table);
              return (
                <button
                  key={table.id}
                  type="button"
                  aria-label={table.code}
                  onClick={() => void onOpenTable(table)}
                  className={`${CARD_SHELL_CLASS} flex h-24 min-h-24 w-full shrink-0 flex-col p-3 text-left transition hover:border-[#2980B9] ${occupied ? "border-[#2980B9] bg-[#EAF3FB]" : "border-[#D5DADF] bg-white"}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-base font-semibold leading-5">{table.name}</span>
                    <span className={`shrink-0 rounded-lg px-2 py-0.5 text-xs font-semibold ${occupied ? "bg-[#2980B9] text-white" : "bg-[#EBEDF0] text-[#34495E]"}`}>
                      {occupied ? tr("table.OCCUPIED") : tr(`table.${table.status}`) === table.status ? tr("table.FREE") : tr(`table.${table.status}`)}
                    </span>
                  </div>
                  <span className="mt-auto flex items-end justify-between gap-2">
                    <span className="text-xs text-[#7F8C8D]">
                      {table.ticketId ? table.ticketId.slice(0, 8) : ""}
                      {table.waiter ? ` · ${table.waiter}` : ""}
                      {table.guests ? ` · ${table.guests}` : ""}
                      {table.openedAt ? ` · ${bakuTimeLabel(table.openedAt)}` : ""}
                    </span>
                    {occupied && total != null ? <span className="text-sm font-semibold tabular-nums">{total.toFixed(2)}</span> : <span />}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <Card className="grid min-h-0 gap-3 overflow-hidden p-3 lg:grid-cols-[12rem_minmax(0,1fr)]">
          <div className="flex gap-2 overflow-x-auto lg:min-h-0 lg:flex-col lg:overflow-y-auto">
            {floor.catalog.categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                className={`shrink-0 rounded-md px-3 py-2.5 text-left text-base font-semibold ${!query && cat.id === category ? "bg-[#2980B9] text-white" : "bg-[#F4F6F7] text-[#2C3E50]"}`}
                onClick={() => {
                  setQuery("");
                  setCategory(cat.id);
                }}
              >
                {cat.name}
              </button>
            ))}
          </div>
          <div className="flex min-w-0 flex-col">
            <Input
              className="mb-3"
              aria-label={tr("ticket.search")}
              placeholder={tr("ticket.search")}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <div className="grid grid-cols-2 gap-2 overflow-y-auto lg:grid-cols-4">
              {items.map((item) => (
                <div key={item.id} className="relative">
                  <button
                    type="button"
                    aria-label={item.name}
                    disabled={!ticket}
                    title={!ticket ? tr("hall.pickTable") : item.name}
                    onClick={() => setPicked(item)}
                    className="flex h-32 w-full flex-col items-center justify-center rounded-md border border-[#D5DADF] bg-white px-2 text-center hover:border-[#2980B9] disabled:opacity-50"
                  >
                    <span className="line-clamp-2 text-lg font-semibold leading-6 text-[#2C3E50]">{item.name}</span>
                    <span className="mt-2 text-base font-bold tabular-nums text-[#1E8449]">{item.priceAzn.toFixed(2)}</span>
                  </button>
                  <button
                    type="button"
                    className="absolute right-1 top-1 rounded p-1 text-[#7F8C8D]"
                    aria-label={tr("hall.soldOut")}
                    disabled
                    title={tr("hall.soldOutUnavailable")}
                  >
                    <Ban className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </Card>

        <Card className="flex min-h-0 flex-col overflow-hidden p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-[#7F8C8D]">{tr("hall.ticketTitle")}</p>
          {!ticket ? <p className="mt-4 text-[13px] text-[#7F8C8D]">{tr("hall.emptyCheck")}</p> : null}
          {ticket && paying ? (
            <PaymentPanel api={api} snap={snap} ticket={ticket} tr={tr} onDone={onPaid} onUnbound={onUnbound} />
          ) : null}
          {ticket && !paying ? (
            <>
              <h2 className="mt-1 text-base font-semibold">{ticket.tableCode || tr("ticket.quick")}</h2>
              {ticket.guestName ? <p className="text-[11px] text-[#7F8C8D]">{ticket.guestName}</p> : null}
              <CheckLines
                ticket={ticket}
                tr={tr}
                discountValue={discount}
                onDiscountChange={setDiscount}
                onDiscount={() => void onDiscount(Number(discount) || 0)}
                onPlus={(line) => {
                  const item = floor.catalog.categories.flatMap((row) => row.items).find((row) => row.plu === line.menuItemPlu);
                  if (!item) return;
                  void onAdd(item, 1, line.modifiers, line.notes, line.seatNo, line.courseNumber, 0);
                }}
                onMinus={(line) => {
                  if (line.qty <= 1) void onVoid(line.id, reason).catch((err: unknown) => setError(err instanceof Error ? err.message : "error"));
                }}
                onVoid={(line) => void onVoid(line.id, reason).catch((err: unknown) => setError(err instanceof Error ? err.message : "error"))}
              />
              <label className="mt-2 text-[13px] font-semibold">
                {tr("ticket.voidReason")}
                <Input aria-label={tr("ticket.voidReason")} value={reason} onChange={(e) => setReason(e.target.value)} />
              </label>
              {error === "void_reason_required" || error === "void_forbidden" ? <p role="alert">{tr("ticket.voidFailed")}</p> : null}
              <div className="mt-3 grid grid-cols-2 gap-2">
                <Button kind="primary" onClick={() => void onFire(0)}>
                  {tr("ticket.send")}
                </Button>
                <Button kind="secondary" onClick={() => void onPrecheck()}>
                  {tr("ticket.precheck")}
                </Button>
                <Button kind="secondary" onClick={() => void onMerge(floor.tickets.find((row) => row.id !== ticket.id && row.status === "OPEN")?.id ?? "")}>
                  {tr("ticket.merge")}
                </Button>
                <Button kind="secondary" onClick={() => setTransfer(true)}>
                  {tr("ticket.move")}
                </Button>
                <Button kind="secondary" disabled title={tr("hall.noDesktopApi")}>
                  {tr("ticket.ikram")}
                </Button>
                <Button kind="secondary" disabled title={tr("hall.noDesktopApi")}>
                  {tr("ticket.limit")}
                </Button>
                <Button kind="secondary" disabled={snap.offline} title={snap.offline ? tr("pay.offlineRoom") : tr("pay.room")} onClick={onPay}>
                  {tr("pay.room")}
                </Button>
                <Button kind="danger" onClick={() => ticket.lines[0] && void onVoid(ticket.lines[0].id, reason)}>
                  {tr("ticket.cancel")}
                </Button>
                {canPay ? (
                  <Button kind="success" className="col-span-2" onClick={onPay}>
                    {tr("ticket.pay")}
                  </Button>
                ) : null}
                {onReprintKitchen ? (
                  <Button kind="secondary" className="col-span-2" onClick={() => void onReprintKitchen()}>
                    {tr("kitchen.reprint")}
                  </Button>
                ) : null}
              </div>
            </>
          ) : null}
        </Card>
      </div>
      {picked && ticket ? (
        <ModifierPickerModal
          item={picked}
          tr={tr}
          onClose={() => setPicked(null)}
          onConfirm={async (payload) => {
            await onAdd(picked, payload.qty, payload.mods, payload.notes, payload.seat, payload.course, payload.portion);
            setPicked(null);
          }}
        />
      ) : null}
      {transfer && ticket ? (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#34495E]/40 p-4">
          <Card className="w-full max-w-xl p-6">
            <h2 className="mb-3 text-[18px] font-semibold">{tr("ticket.move")}</h2>
            <div className="grid grid-cols-4 gap-2">
              {floor.tables
                .filter((table) => !table.ticketId)
                .map((table) => (
                  <Button
                    key={table.id}
                    kind="secondary"
                    onClick={() => {
                      void onMove(table.id);
                      setTransfer(false);
                    }}
                  >
                    {table.code}
                  </Button>
                ))}
            </div>
            <div className="mt-4 flex justify-end">
              <Button kind="secondary" onClick={() => setTransfer(false)}>
                {tr("shell.cancel")}
              </Button>
            </div>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
