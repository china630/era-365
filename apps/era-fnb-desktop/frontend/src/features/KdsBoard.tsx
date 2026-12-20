import type { KdsLine } from "../bindings/types";

export function KdsBoard({
  lines,
  tr,
  onBump,
}: {
  lines: KdsLine[];
  tr: (key: string) => string;
  onBump: (lineId: string, status: string) => Promise<void>;
}) {
  if (lines.length === 0) return <p>{tr("kds.empty")}</p>;
  return (
    <div className="kds-board" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 12 }}>
      {lines.map((line) => (
        <article key={line.lineId} data-band={line.band} style={{ border: "1px solid #ccc", padding: 8 }}>
          <p>{`${line.tableCode || tr("ticket.quick")} · ${line.station}`}</p>
          <p>{`${line.qty} ${line.description}`}</p>
          <p>{`${line.minutes} ${tr("kds.minutes")}`}</p>
          <button type="button" onClick={() => void onBump(line.lineId, "IN_PREP")}>
            {tr("kds.started")}
          </button>
          <button type="button" onClick={() => void onBump(line.lineId, "DONE")}>
            {tr("kds.ready")}
          </button>
          <button type="button" onClick={() => void onBump(line.lineId, "SERVED")}>
            {tr("kds.served")}
          </button>
        </article>
      ))}
    </div>
  );
}
