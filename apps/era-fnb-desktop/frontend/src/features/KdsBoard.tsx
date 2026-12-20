import type { KdsLine } from "../bindings/types";
import { Button, Card, Check } from "../ui/primitives";

function bandClass(line: KdsLine): string {
  if (line.kitchenStatus === "DONE" || line.kitchenStatus === "SERVED") {
    return "border-[#D5DADF] bg-white border-l-4 border-l-[#EBEDF0]";
  }
  if (line.minutes < 10) return "border-[#D5DADF] bg-white border-l-4 border-l-[#27AE60]";
  if (line.minutes <= 20) return "border-[#D5DADF] bg-white border-l-4 border-l-amber-500";
  return "border-[#D5DADF] bg-white border-l-4 border-l-[#C0392B]";
}

export function KdsBoard({
  lines,
  tr,
  sound,
  onSound,
  station,
  onStation,
  onBump,
}: {
  lines: KdsLine[];
  tr: (key: string) => string;
  sound: boolean;
  onSound: (on: boolean) => void;
  station: string;
  onStation: (station: string) => void;
  onBump: (lineId: string, status: string) => Promise<void>;
}) {
  const stations = [...new Set(lines.map((line) => line.station).filter(Boolean))];
  const visible = station ? lines.filter((line) => line.station === station) : lines;
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <span className="inline-flex items-center gap-1 text-[11px]"><i className="inline-block h-3 w-3 rounded-sm bg-[#27AE60]" />{tr("kds.fresh")}</span>
        <span className="inline-flex items-center gap-1 text-[11px]"><i className="inline-block h-3 w-3 rounded-sm bg-amber-500" />{tr("kds.warn")}</span>
        <span className="inline-flex items-center gap-1 text-[11px]"><i className="inline-block h-3 w-3 rounded-sm bg-[#C0392B]" />{tr("kds.late")}</span>
        <span className="inline-flex items-center gap-1 text-[11px]"><i className="inline-block h-3 w-3 rounded-sm bg-[#EBEDF0]" />{tr("kds.ready")}</span>
        <Check label={tr("kds.sound")} checked={sound} onChange={onSound} />
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={`h-8 rounded-full px-3 text-xs font-semibold ${station === "" ? "bg-[#2980B9] text-white" : "bg-white ring-1 ring-[#D5DADF]"}`} onClick={() => onStation("")}>
          {tr("checks.all")}
        </button>
        {stations.map((name) => (
          <button
            key={name}
            type="button"
            className={`h-8 rounded-full px-3 text-xs font-semibold ${station === name ? "bg-[#2980B9] text-white" : "bg-white ring-1 ring-[#D5DADF]"}`}
            onClick={() => onStation(name)}
          >
            {name}
          </button>
        ))}
      </div>
      {visible.length === 0 ? <p>{tr("kds.empty")}</p> : null}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        {visible.map((line) => (
          <Card key={line.lineId} className={`p-3 ${bandClass(line)}`}>
            <p className="text-[11px] text-[#7F8C8D]">{`${line.tableCode || tr("ticket.quick")} · ${line.station}`}</p>
            <p className="text-base font-semibold">{`${line.qty} ${line.description}`}</p>
            <p className="text-[13px]">{`${line.minutes} ${tr("kds.minutes")}`}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Button kind="secondary" onClick={() => void onBump(line.lineId, "IN_PREP")}>
                {tr("kds.started")}
              </Button>
              <Button kind="success" onClick={() => void onBump(line.lineId, "DONE")}>
                {tr("kds.ready")}
              </Button>
              <Button kind="primary" onClick={() => void onBump(line.lineId, "SERVED")}>
                {tr("kds.served")}
              </Button>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
