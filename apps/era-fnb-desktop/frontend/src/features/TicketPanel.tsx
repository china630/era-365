import { useMemo, useState } from "react";
import type { CatalogItem, FloorView, Ticket } from "../bindings/types";

export function TicketPanel({
  floor,
  ticket,
  kiosk,
  tr,
  onAdd,
  onFire,
  onVoid,
  onDiscount,
  onPrecheck,
  onMove,
  onMerge,
  onPay,
  onReprintKitchen,
}: {
  floor: FloorView;
  ticket: Ticket;
  kiosk: boolean;
  tr: (key: string) => string;
  onAdd: (item: CatalogItem, qty: number, mods: { modifierId: string; name: string; priceDeltaAzn: number; qty: number }[], notes: string, seat: number, course: number, portion: number) => Promise<void>;
  onFire: (course: number) => Promise<void>;
  onVoid: (lineId: string, reason: string) => Promise<void>;
  onDiscount: (percent: number) => Promise<void>;
  onPrecheck: () => Promise<void>;
  onMove: (tableId: string) => Promise<void>;
  onMerge: (sourceId: string) => Promise<void>;
  onPay: () => void;
  onReprintKitchen?: () => Promise<void>;
}) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState(floor.catalog.categories[0]?.id ?? "");
  const [picked, setPicked] = useState<CatalogItem | null>(null);
  const [chosen, setChosen] = useState<string[]>([]);
  const [notes, setNotes] = useState("");
  const [seat, setSeat] = useState(1);
  const [course, setCourse] = useState(1);
  const [qty, setQty] = useState("1");
  const [portion, setPortion] = useState(0);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const items = useMemo(() => {
    const needle = query.toLowerCase();
    if (needle) {
      return floor.catalog.categories.flatMap((row) => row.items).filter((item) => item.name.toLowerCase().includes(needle));
    }
    return floor.catalog.categories.find((row) => row.id === category)?.items ?? [];
  }, [floor, category, query]);

  function toggleMod(group: CatalogItem["modifierGroups"][number], modId: string, on: boolean) {
    if (!on) {
      setChosen(chosen.filter((id) => id !== modId));
      return;
    }
    const inGroup = group.modifiers.filter((mod) => chosen.includes(mod.id)).length;
    if (group.maxSelect > 0 && inGroup >= group.maxSelect) return;
    setChosen([...chosen, modId]);
  }

  async function add() {
    if (!picked) return;
    const mods = picked.modifierGroups.flatMap((group) =>
      group.modifiers.filter((mod) => chosen.includes(mod.id)).map((mod) => ({ modifierId: mod.id, name: mod.name, priceDeltaAzn: mod.priceDeltaAzn, qty: 1 })),
    );
    try {
      await onAdd(picked, Math.max(1, Number(qty) || 1), mods, notes, seat, course, portion);
      setPicked(null);
      setChosen([]);
      setNotes("");
      setPortion(0);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "error");
    }
  }

  const tile = kiosk ? 56 : 40;

  return (
    <div className="ticket-layout">
      <div>
        <input aria-label={tr("ticket.search")} value={query} onChange={(e) => setQuery(e.target.value)} />
        <div className="hall-grid">
          {floor.catalog.categories.map((cat) => (
            <button key={cat.id} type="button" style={{ minHeight: tile, minWidth: tile }} onClick={() => setCategory(cat.id)}>
              {cat.name}
            </button>
          ))}
        </div>
        <div className="hall-grid">
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              data-dish={item.plu}
              style={{ minHeight: Math.max(tile, kiosk ? 56 : 40), minWidth: 56 }}
              onClick={() => {
                setPicked(item);
                setPortion(0);
                setChosen([]);
              }}
            >
              {item.name}
            </button>
          ))}
        </div>
        {picked ? (
          <div>
            {picked.portions.length > 0 ? (
              <label>
                {tr("ticket.portion")}
                <select aria-label={tr("ticket.portion")} value={portion} onChange={(e) => setPortion(Number(e.target.value))}>
                  <option value={0}>{picked.name}</option>
                  {picked.portions.map((row) => (
                    <option key={row.id} value={row.priceAzn}>
                      {row.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            {picked.modifierGroups.map((group) => (
              <fieldset key={group.id}>
                <legend>{group.name}</legend>
                {group.modifiers.map((mod) => (
                  <label key={mod.id}>
                    <input
                      type="checkbox"
                      aria-label={mod.name}
                      checked={chosen.includes(mod.id)}
                      onChange={(e) => toggleMod(group, mod.id, e.target.checked)}
                    />
                    {mod.name}
                  </label>
                ))}
              </fieldset>
            ))}
            <label>
              {tr("ticket.qty")}
              <input aria-label={tr("ticket.qty")} value={qty} onChange={(e) => setQty(e.target.value)} />
            </label>
            <label>
              {tr("ticket.note")}
              <input value={notes} onChange={(e) => setNotes(e.target.value)} />
            </label>
            <label>
              {tr("ticket.seat")}
              <input type="number" min={1} value={seat} onChange={(e) => setSeat(Number(e.target.value))} />
            </label>
            <label>
              {tr("ticket.course")}
              <select value={course} onChange={(e) => setCourse(Number(e.target.value))}>
                <option value={1}>1</option>
                <option value={2}>2</option>
                <option value={3}>3</option>
                <option value={0}>{tr("ticket.hold")}</option>
              </select>
            </label>
            {kiosk ? (
              <div className="numpad">
                {["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"].map((digit) => (
                  <button key={digit} type="button" style={{ minWidth: 56, minHeight: 56 }} onClick={() => setQty(digit)}>
                    {digit}
                  </button>
                ))}
              </div>
            ) : null}
            <button type="button" className="shell-btn shell-btn--primary" onClick={() => void add()}>
              {tr("ticket.add")}
            </button>
            {error.startsWith("modifier_required") ? <p role="alert">{tr("ticket.needModifier")}</p> : null}
          </div>
        ) : null}
      </div>
      <div>
        <h2>{ticket.tableCode || tr("ticket.quick")}</h2>
        <ul>
          {ticket.lines.map((line) => (
            <li key={line.id}>
              {`${line.qty} ${line.description} ${line.kitchenStatus}`}
              <button
                type="button"
                onClick={() =>
                  void onVoid(line.id, reason).catch((err: unknown) => setError(err instanceof Error ? err.message : "error"))
                }
              >
                {tr("ticket.void")}
              </button>
            </li>
          ))}
        </ul>
        <label>
          {tr("ticket.voidReason")}
          <input aria-label={tr("ticket.voidReason")} value={reason} onChange={(e) => setReason(e.target.value)} />
        </label>
        {error === "void_reason_required" || error === "void_forbidden" ? <p role="alert">{tr("ticket.voidFailed")}</p> : null}
        <p>{`${tr("ticket.total")}: ${ticket.totalAzn.toFixed(2)}`}</p>
        <button type="button" onClick={() => void onFire(0)}>
          {tr("ticket.send")}
        </button>
        {onReprintKitchen ? (
          <button type="button" onClick={() => void onReprintKitchen()}>
            {tr("kitchen.reprint")}
          </button>
        ) : null}
        {[1, 2, 3].map((n) => (
          <button key={n} type="button" onClick={() => void onFire(n)}>
            {`${tr("ticket.course")} ${n}`}
          </button>
        ))}
        <button type="button" onClick={() => void onDiscount(10)}>
          {tr("ticket.discount")}
        </button>
        <button type="button" onClick={() => void onPrecheck()}>
          {tr("ticket.precheck")}
        </button>
        <button type="button" className="shell-btn shell-btn--primary" onClick={onPay}>
          {tr("ticket.pay")}
        </button>
        <button type="button" onClick={() => void onMove(floor.tables.find((table) => !table.ticketId)?.id ?? "")}>
          {tr("ticket.move")}
        </button>
        <button type="button" onClick={() => void onMerge(floor.tickets.find((row) => row.id !== ticket.id && row.status === "OPEN")?.id ?? "")}>
          {tr("ticket.merge")}
        </button>
      </div>
    </div>
  );
}
