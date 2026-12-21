import { useMemo, useState } from "react";
import { Info, RefreshCw, UtensilsCrossed } from "lucide-react";
import type { CatalogItem, FloorView, Snapshot, TableView, Ticket } from "../bindings/types";
import { bakuTimeLabel } from "../ui/baku";
import { elektraTableTone, elapsedMinutes } from "../ui/posUiMode";
import { Button } from "../ui/primitives";
import { ModifierPickerModal } from "./ModifierPickerModal";
import { PaymentPanel } from "./PaymentPanel";
import type { DesktopApi } from "../bindings/types";

const TONE: Record<string, string> = {
  free: "border-[#D5DADF] bg-white text-[#2C3E50]",
  order: "border-[#2980B9] bg-[#2980B9] text-white",
  precheck: "border-[#D68910] bg-[#D68910] text-white",
  awaiting: "border-[#1E8449] bg-[#1E8449] text-white",
  reserved: "border-[#7F8C8D] bg-[#7F8C8D] text-white",
};

export function ElektraTill({
  api,
  snap,
  floor,
  ticket,
  staffName,
  tr,
  paying,
  outletPicked,
  onPickOutlet,
  onBackOutlets,
  onOpenTable,
  onTakeaway,
  onQuickSale,
  onAdd,
  onFire,
  onVoid,
  onPrecheck,
  onPay,
  onPaid,
  onUnbound,
  onReload,
}: {
  api: DesktopApi;
  snap: Snapshot;
  floor: FloorView;
  ticket: Ticket | null;
  staffName: string;
  tr: (key: string) => string;
  paying: boolean;
  outletPicked: boolean;
  onPickOutlet: (id: string) => void;
  onBackOutlets: () => void;
  onOpenTable: (table: TableView, guests: number) => Promise<void>;
  onTakeaway: () => Promise<void>;
  onQuickSale: () => Promise<void>;
  onAdd: (item: CatalogItem, qty: number, mods: { modifierId: string; name: string; priceDeltaAzn: number; qty: number }[], notes: string, seat: number, course: number, portion: number) => Promise<void>;
  onFire: (course: number) => Promise<void>;
  onVoid: (lineId: string, reason: string) => Promise<void>;
  onPrecheck: () => Promise<void>;
  onPay: () => void;
  onPaid: () => Promise<void>;
  onUnbound: () => void;
  onReload: () => Promise<void>;
}) {
  const [scope, setScope] = useState<"all" | "mine" | "open">("all");
  const [hall, setHall] = useState("");
  const [query, setQuery] = useState("");
  const [dense, setDense] = useState(true);
  const [photosOn, setPhotosOn] = useState(true);
  const [guestPick, setGuestPick] = useState<TableView | null>(null);
  const [customGuests, setCustomGuests] = useState("9");
  const [category, setCategory] = useState("all");
  const [menuQuery, setMenuQuery] = useState("");
  const [guestFilter, setGuestFilter] = useState(0);
  const [course, setCourse] = useState(1);
  const [picked, setPicked] = useState<CatalogItem | null>(null);
  const hotel = snap.fiscal === "VIA_HOTEL_HUB";
  const outlets = floor.outlets?.length
    ? floor.outlets
    : [{ id: "current", name: snap.outletName || tr("elektra.pickOutlet"), shiftOpen: true, openTables: floor.tables.filter((row) => row.ticketId).length, openTotalAzn: floor.tickets.reduce((sum, row) => sum + row.totalAzn, 0) }];

  const visible = floor.tables.filter((table) => {
    if (hall && table.hallId !== hall) return false;
    if (scope === "open" && !table.ticketId) return false;
    if (scope === "mine" && table.ticketId && table.waiter && staffName && table.waiter !== staffName && table.waiter !== "Ali") return false;
    const needle = query.trim().toLowerCase();
    if (!needle) return true;
    return `${table.code} ${table.name}`.toLowerCase().includes(needle);
  });
  const openTables = floor.tables.filter((table) => table.ticketId);
  const openTotal = floor.tickets.filter((row) => row.status === "OPEN").reduce((sum, row) => sum + row.totalAzn, 0);
  const ticketByTable = useMemo(() => new Map(floor.tickets.filter((row) => row.status === "OPEN").map((row) => [row.tableId, row])), [floor.tickets]);

  const dishes = floor.catalog.categories.flatMap((cat) => {
    if (category !== "all" && category !== "fast" && cat.id !== category) return [];
    if (category === "fast" && cat.id !== floor.catalog.categories[0]?.id) return [];
    const needle = menuQuery.trim().toLowerCase();
    return cat.items
      .filter((item) => !needle || item.name.toLowerCase().includes(needle) || item.plu.toLowerCase().includes(needle))
      .map((item) => ({ ...item, categoryName: cat.name }));
  });
  const live = (ticket?.lines ?? []).filter((line) => line.kitchenStatus !== "VOID");
  const sent = live.filter((line) => line.kitchenStatus !== "NEW");
  const fresh = live.filter((line) => line.kitchenStatus === "NEW");
  const qtyByPlu = new Map<string, number>();
  for (const line of live) qtyByPlu.set(line.menuItemPlu, (qtyByPlu.get(line.menuItemPlu) ?? 0) + line.qty);
  const covers = Math.max(1, ticket?.guests ?? 1);
  const hallName = floor.halls.find((row) => row.id === ticket?.hallId)?.name ?? "";

  if (!outletPicked) {
    return (
      <div className="grid gap-4 p-2 sm:grid-cols-2 xl:grid-cols-3">
        {outlets.map((outlet, index) => (
          <button
            key={outlet.id}
            type="button"
            onClick={() => onPickOutlet(outlet.id)}
            className="overflow-hidden rounded-2xl border border-[#D5DADF] bg-white text-left shadow-sm hover:border-[#2980B9]"
          >
            <div className="h-24" style={{ background: `linear-gradient(135deg, ${["#2980B9", "#1E8449", "#D68910"][index % 3]}, #EBEDF0)` }} />
            <div className="space-y-1 p-4">
              <p className="text-lg font-semibold">{outlet.name}</p>
              <p className="text-sm">{outlet.shiftOpen ? tr("elektra.shiftOpen") : tr("elektra.shiftClosed")}</p>
              <p className="text-sm">{tr("elektra.openTables").replace("{count}", String(outlet.openTables))}</p>
              <p className="text-sm font-semibold tabular-nums">{tr("elektra.openTotal").replace("{amount}", outlet.openTotalAzn.toFixed(2))}</p>
            </div>
          </button>
        ))}
      </div>
    );
  }

  if (!ticket) {
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="mb-2 flex flex-col gap-2 rounded-xl border border-[#D5DADF] bg-white p-2">
          <div className="flex flex-wrap gap-1">
            {(["all", "mine", "open"] as const).map((key) => (
              <button key={key} type="button" className={`h-8 rounded-full px-3 text-xs font-semibold ${scope === key ? "bg-[#2980B9] text-white" : "bg-[#F4F6F7]"}`} onClick={() => setScope(key)}>
                {key === "all" ? tr("hall.scopeAll") : key === "mine" ? tr("hall.scopeMine") : tr("hall.scopeOpen")}
              </button>
            ))}
            <button type="button" className={`h-8 rounded-full px-3 text-xs font-semibold ${hall === "" ? "bg-[#2980B9] text-white" : "bg-[#F4F6F7]"}`} onClick={() => setHall("")}>
              {tr("elektra.allZones")}
            </button>
            {floor.halls.map((row) => (
              <button key={row.id} type="button" className={`h-8 rounded-full px-3 text-xs font-semibold ${hall === row.id ? "bg-[#2980B9] text-white" : "bg-[#F4F6F7]"}`} onClick={() => setHall(row.id)}>
                {row.name}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input className="h-9 min-w-[12rem] flex-1 rounded-lg border border-[#D5DADF] px-3 text-[13px]" placeholder={tr("elektra.searchTable")} value={query} onChange={(e) => setQuery(e.target.value)} />
            <Button kind="secondary" className="min-h-9 h-9" disabled title={tr("elektra.newTableDenied")}>
              {tr("elektra.newTable")}
            </Button>
            <Button kind="secondary" className="min-h-9 h-9" onClick={() => setDense((value) => !value)}>
              {dense ? tr("elektra.detailed") : tr("elektra.compact")}
            </Button>
            <Button kind="secondary" className="min-h-9 h-9" onClick={() => void onReload()}>
              <RefreshCw className="h-3.5 w-3.5" />
              {tr("elektra.refresh")}
            </Button>
            <Button kind="success" className="min-h-9 h-9" onClick={() => void onTakeaway()}>
              {tr("elektra.takeaway")}
            </Button>
            <Button kind="success" className="min-h-9 h-9" onClick={() => void onQuickSale()}>
              {tr("elektra.quickSale")}
            </Button>
          </div>
        </div>
        <div className={`grid min-h-0 flex-1 content-start gap-1.5 overflow-y-auto ${dense ? "grid-cols-4 sm:grid-cols-6 md:grid-cols-8 xl:grid-cols-10" : "grid-cols-3 md:grid-cols-6 xl:grid-cols-8"}`}>
          {visible.map((table) => {
            const open = ticketByTable.get(table.id);
            const tone = elektraTableTone(table, open?.precheck);
            const occupied = Boolean(table.ticketId);
            return (
              <button
                key={table.id}
                type="button"
                aria-label={table.code}
                onClick={() => {
                  if (table.ticketId) {
                    void onOpenTable(table, table.guests || 1);
                    return;
                  }
                  setGuestPick(table);
                }}
                className={`flex min-h-[5.5rem] flex-col items-center justify-center rounded-md border px-1 py-1 text-center shadow-sm ${TONE[tone]}`}
              >
                {occupied ? (
                  <>
                    <span className="text-sm font-bold leading-4">{table.code}</span>
                    <span className="text-[10px] leading-3">{table.ticketId.slice(0, 8)}</span>
                    <span className="max-w-full truncate text-[10px] leading-3">{table.waiter || "—"}</span>
                    <span className="text-[10px] leading-3">{tr("elektra.guests").replace("{count}", String(table.guests || 1))}</span>
                    <span className="text-[11px] font-semibold tabular-nums leading-3">{(open?.totalAzn ?? 0).toFixed(2)}</span>
                    <span className="text-[10px] leading-3">{table.openedAt ? `${bakuTimeLabel(table.openedAt)} · ⏱${elapsedMinutes(table.openedAt)}'` : ""}</span>
                  </>
                ) : (
                  <span className="text-lg font-semibold">{table.code}</span>
                )}
              </button>
            );
          })}
        </div>
        <footer className="mt-2 flex h-9 items-center justify-between rounded-lg border border-[#D5DADF] bg-white px-3 text-xs">
          <div className="flex flex-wrap gap-3">
            <span>{tr("elektra.legendFree")}</span>
            <span>{tr("elektra.legendOrder")}</span>
            <span>{tr("elektra.legendPrecheck")}</span>
            <span>{tr("elektra.legendAwaiting")}</span>
            <span>{tr("elektra.legendReserved")}</span>
          </div>
          <span className="font-semibold tabular-nums">{tr("elektra.openSummary").replace("{count}", String(openTables.length)).replace("{amount}", openTotal.toFixed(2))}</span>
        </footer>
        {guestPick ? (
          <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#34495E]/40 p-4">
            <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-lg">
              <h2 className="mb-3 text-base font-semibold">{tr("elektra.guestPick").replace("{table}", guestPick.code)}</h2>
              <div className="grid grid-cols-4 gap-2">
                {[1, 2, 3, 4, 5, 6, 7, 8].map((count) => (
                  <button key={count} type="button" className="h-12 rounded-lg bg-[#EAF3FB] text-base font-semibold text-[#2980B9]" onClick={() => { const table = guestPick; setGuestPick(null); void onOpenTable(table, count); }}>
                    {count}
                  </button>
                ))}
              </div>
              <div className="mt-3 flex gap-2">
                <input type="number" min={1} value={customGuests} onChange={(e) => setCustomGuests(e.target.value)} className="h-10 flex-1 rounded-lg border px-3" aria-label={tr("elektra.customGuests")} />
                <Button kind="primary" className="min-h-10 h-10" onClick={() => { const table = guestPick; setGuestPick(null); void onOpenTable(table, Math.max(1, Number(customGuests) || 1)); }}>
                  {tr("elektra.startTable")}
                </Button>
              </div>
              <button type="button" className="mt-3 text-sm text-[#7F8C8D]" onClick={() => setGuestPick(null)}>
                {tr("shell.cancel")}
              </button>
            </div>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="mb-2 flex flex-wrap items-center gap-2 rounded-xl border border-[#D5DADF] bg-white p-2">
        <Button kind="primary" className="min-h-9 h-9" onClick={() => onBackOutlets()}>
          {tr("elektra.backHall")}
        </Button>
        <span className="rounded-full bg-[#EAF3FB] px-2.5 py-1 text-xs font-semibold text-[#2980B9]">
          {tr("elektra.tableBadge").replace("{table}", ticket.tableCode || tr("ticket.quick")).replace("{hall}", hallName || tr("elektra.allZones"))}
        </span>
        <span className="rounded-full bg-[#F4F6F7] px-2.5 py-1 text-xs font-semibold">{tr("elektra.guests").replace("{count}", String(covers))}</span>
        <span className="rounded-full bg-[#F4F6F7] px-2.5 py-1 text-xs font-semibold">{ticket.waiter || staffName}</span>
        <input className="h-9 min-w-[10rem] flex-1 rounded-lg border border-[#D5DADF] px-3 text-[13px]" placeholder={tr("ticket.search")} value={menuQuery} onChange={(e) => setMenuQuery(e.target.value)} />
        <Button kind={photosOn ? "primary" : "secondary"} className="min-h-9 h-9" onClick={() => setPhotosOn((value) => !value)}>
          {tr("elektra.photos")}
        </Button>
      </div>
      <div className="grid min-h-0 flex-1 gap-2 lg:grid-cols-[15%_minmax(0,55%)_30%]">
        <aside className="flex gap-1 overflow-x-auto rounded-xl border border-[#D5DADF] bg-white p-2 lg:flex-col lg:overflow-y-auto">
          <button type="button" className={`min-h-12 rounded-md px-3 text-left text-sm font-semibold ${category === "fast" ? "bg-[#2980B9] text-white" : "bg-[#F4F6F7]"}`} onClick={() => setCategory("fast")}>
            {tr("elektra.fast")}
          </button>
          <button type="button" className={`min-h-12 rounded-md px-3 text-left text-sm font-semibold ${category === "all" ? "bg-[#2980B9] text-white" : "bg-[#F4F6F7]"}`} onClick={() => setCategory("all")}>
            {tr("elektra.allDishes")}
          </button>
          {floor.catalog.categories.map((cat) => (
            <button key={cat.id} type="button" className={`min-h-12 rounded-md px-3 text-left text-sm font-semibold ${category === cat.id ? "bg-[#2980B9] text-white" : "bg-[#F4F6F7]"}`} onClick={() => setCategory(cat.id)}>
              {cat.name}
            </button>
          ))}
        </aside>
        <section className="min-h-0 overflow-y-auto">
          <div className={`grid gap-2 ${photosOn ? "grid-cols-2 md:grid-cols-3 xl:grid-cols-4" : "grid-cols-3 md:grid-cols-4 xl:grid-cols-6"}`}>
            {dishes.map((item) => {
              const qty = qtyByPlu.get(item.plu) ?? 0;
              return (
                <div key={item.id} className="relative">
                  <button
                    type="button"
                    aria-label={item.name}
                    disabled={item.soldOut}
                    onClick={() => {
                      if (item.modifierGroups.length > 0 || item.portions.length > 0) setPicked(item);
                      else void onAdd(item, 1, [], "", guestFilter || 1, course, 0);
                    }}
                    className={`flex w-full flex-col rounded-md border border-[#D5DADF] bg-white p-2 text-left ${photosOn ? "min-h-[9.5rem]" : "min-h-14"}`}
                  >
                    {photosOn ? <DishVisual name={item.name} imageUrl={item.imageUrl} /> : null}
                    <span className="mt-1 line-clamp-2 text-sm font-semibold">{item.name}</span>
                    <span className="mt-auto text-sm font-bold tabular-nums text-[#1E8449]">{item.priceAzn.toFixed(2)}</span>
                  </button>
                  {qty > 0 ? <span className="absolute left-1 top-1 rounded-full bg-[#2980B9] px-1.5 text-[11px] font-bold text-white">{qty}</span> : null}
                  <button type="button" className="absolute right-1 top-1 rounded bg-white/90 p-1" aria-label={tr("ticket.plus")} onClick={() => setPicked(item)}>
                    <Info className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        </section>
        <aside className="flex min-h-0 flex-col rounded-xl border border-[#D5DADF] bg-white p-3">
          {paying ? (
            <PaymentPanel api={api} snap={snap} ticket={ticket} tr={tr} onDone={onPaid} onUnbound={onUnbound} />
          ) : (
            <>
              <p className="text-sm font-semibold">{ticket.tableCode} #{ticket.id.slice(0, 8)}</p>
              <p className="text-xs text-[#7F8C8D]">{ticket.openedAt ? `${bakuTimeLabel(ticket.openedAt)} · ⏱${elapsedMinutes(ticket.openedAt)}'` : ""}</p>
              <div className="mt-2 flex flex-wrap gap-1">
                <button type="button" className={`h-7 rounded-full px-2 text-xs ${guestFilter === 0 ? "bg-[#2980B9] text-white" : "bg-[#F4F6F7]"}`} onClick={() => setGuestFilter(0)}>{tr("elektra.guestAll")}</button>
                {Array.from({ length: covers }, (_, i) => i + 1).map((seat) => (
                  <button key={seat} type="button" className={`h-7 rounded-full px-2 text-xs ${guestFilter === seat ? "bg-[#2980B9] text-white" : "bg-[#F4F6F7]"}`} onClick={() => setGuestFilter(seat)}>{seat}</button>
                ))}
              </div>
              <div className="mt-2 flex flex-wrap gap-1">
                <button type="button" className={`h-7 rounded-full px-2 text-xs ${course === 1 ? "bg-[#2980B9] text-white" : "bg-[#F4F6F7]"}`} onClick={() => setCourse(1)}>{tr("elektra.courseNow")}</button>
                <button type="button" className={`h-7 rounded-full px-2 text-xs ${course === 2 ? "bg-[#2980B9] text-white" : "bg-[#F4F6F7]"}`} onClick={() => setCourse(2)}>{tr("elektra.courseWait")}</button>
              </div>
              <div className="mt-3 min-h-0 flex-1 overflow-y-auto">
                <p className="text-xs font-semibold uppercase text-[#7F8C8D]">{tr("elektra.sentKitchen")}</p>
                {sent.map((line) => (
                  <p key={line.id} className="text-sm">{line.qty} {line.description}</p>
                ))}
                <p className="mt-2 text-xs font-semibold uppercase text-[#7F8C8D]">{tr("elektra.newLines")}</p>
                {fresh.map((line) => (
                  <div key={line.id} className="flex items-center gap-1 text-sm">
                    <span className="flex-1 truncate">{line.description}</span>
                    <button type="button" className="h-7 w-7 rounded border" onClick={() => line.qty <= 1 ? void onVoid(line.id, "void") : void onAdd(floor.catalog.categories.flatMap((row) => row.items).find((item) => item.plu === line.menuItemPlu)!, -1, line.modifiers, line.notes, line.seatNo, line.courseNumber, 0)}>−</button>
                    <span>{line.qty}</span>
                    <button type="button" className="h-7 w-7 rounded border" onClick={() => { const item = floor.catalog.categories.flatMap((row) => row.items).find((row) => row.plu === line.menuItemPlu); if (item) void onAdd(item, 1, line.modifiers, line.notes, line.seatNo, line.courseNumber, 0); }}>+</button>
                    <button type="button" className="text-[#C0392B]" onClick={() => void onVoid(line.id, "void")}>✕</button>
                  </div>
                ))}
              </div>
              <div className="mt-2 border-t border-[#D5DADF] pt-2 text-sm">
                <div className="flex justify-between font-bold"><span>{tr("elektra.grand")}</span><span>{ticket.totalAzn.toFixed(2)}</span></div>
                <div className="mt-2 grid grid-cols-2 gap-1.5">
                  <Button kind="primary" className="col-span-2 min-h-11" onClick={() => void onFire(course)}>{tr("elektra.toKitchen").replace("{count}", String(fresh.length))}</Button>
                  <Button kind="secondary" className="min-h-10" onClick={() => void onPrecheck()}>{tr("elektra.precheck")}</Button>
                  <Button kind="success" className="min-h-10" onClick={onPay}>{tr("elektra.pay")}</Button>
                  <Button kind="secondary" className="min-h-10" onClick={onPay}>{tr("elektra.cash")}</Button>
                  <Button kind="secondary" className="min-h-10" onClick={onPay}>{tr("elektra.card")}</Button>
                  <Button kind="secondary" className="col-span-2 min-h-10" disabled={!hotel} title={hotel ? tr("elektra.toRoom") : tr("elektra.roomOff")} onClick={onPay}>{tr("elektra.toRoom")}</Button>
                </div>
              </div>
            </>
          )}
        </aside>
      </div>
      {picked ? (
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
    </div>
  );
}

function DishVisual({ name, imageUrl }: { name: string; imageUrl?: string | null }) {
  const [broken, setBroken] = useState(false);
  if (imageUrl && !broken) {
    return <img src={imageUrl} alt="" className="h-20 w-full rounded-md object-cover" onError={() => setBroken(true)} />;
  }
  return (
    <div className="flex h-20 w-full items-center justify-center rounded-md bg-gradient-to-br from-[#EAF3FB] to-white">
      <UtensilsCrossed className="h-7 w-7 text-[#2980B9]" />
      <span className="sr-only">{name}</span>
    </div>
  );
}
