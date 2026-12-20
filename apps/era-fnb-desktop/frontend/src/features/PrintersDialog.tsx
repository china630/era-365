import { useState } from "react";
import { DialogFrame } from "@era/desktop-shell/dialogs/DialogFrame";
import { EnumSelect, HostPortField, PrinterSelect } from "@era/desktop-shell/dialogs/settingsControls";
import type { DesktopApi, Snapshot } from "../bindings/types";

export function PrintersDialog({
  api,
  snap,
  tr,
  labels,
  onClose,
  onSaved,
}: {
  api: DesktopApi;
  snap: Snapshot;
  tr: (key: string) => string;
  labels: { ok: string; cancel: string };
  onClose: () => void;
  onSaved: (notice: string) => Promise<void>;
}) {
  const printers = snap.printers ?? [];
  const [printer, setPrinter] = useState(printers[0]?.name ?? "");
  const [width, setWidth] = useState(String(printers[0]?.widthMm ?? 80));
  const [page, setPage] = useState(printers[0]?.codePage || "CP857");
  const [host, setHost] = useState(printers.find((row) => row.kind === "NETWORK")?.host ?? "");
  const [port, setPort] = useState(printers.find((row) => row.kind === "NETWORK")?.port || 9100);
  const [windows, setWindows] = useState<string[]>([]);
  const routes = snap.printRoutes ?? [];

  return (
    <DialogFrame
      title={tr("shell.settings.printers")}
      labels={labels}
      onCancel={onClose}
      onSubmit={() => {
        void api.printTestPage(printer, Number(width), page).then(async () => {
          await onSaved(tr("printers.sent"));
        });
      }}
    >
      {printers.length === 0 ? <p>{tr("printers.empty")}</p> : null}
      <ul>
        {printers.map((item) => (
          <li key={item.id}>{`${item.name} ${item.kind} ${item.status}`}</li>
        ))}
      </ul>
      <PrinterSelect
        label={tr("status.printers")}
        value={printer}
        options={printers.length > 0 ? printers.map((row) => row.name) : [printer || "Adisyon"]}
        onChange={setPrinter}
      />
      <EnumSelect label={tr("printers.width")} value={width} options={["58", "80"]} onChange={setWidth} />
      <EnumSelect label={tr("printers.page")} value={page} options={["CP857", "WPC1254", "UTF-8"]} onChange={setPage} />
      <HostPortField label={tr("printers.addNet")} host={host} port={port} onHost={setHost} onPort={setPort} />
      <button
        type="button"
        className="shell-btn"
        onClick={() => void api.listWindowsPrinters().then((names) => setWindows(names))}
      >
        {tr("printers.addUsb")}
      </button>
      {windows.length > 0 ? (
        <PrinterSelect label={tr("printers.bind")} value={windows[0] ?? ""} options={windows} onChange={(name) => void api.bindLocalPrinter(name, Number(width))} />
      ) : null}
      <p>{tr("printers.routes")}</p>
      {routes.length === 0 ? <p>{tr("printers.routesEmpty")}</p> : null}
      <ul>
        {routes.map((route, index) => (
          <li key={`${route.printerId}-${index}`}>{`${route.documentType} ${route.station} → ${route.printerId} ×${route.copies}`}</li>
        ))}
      </ul>
      <p>{`${tr("printers.relay")}: ${snap.deviceId || "—"}`}</p>
    </DialogFrame>
  );
}
