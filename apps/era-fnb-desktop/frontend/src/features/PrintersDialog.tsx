import { useState } from "react";
import type { DesktopApi, Snapshot } from "../bindings/types";
import { Button, Card, Field, Input, List, ListItem, Select } from "../ui/primitives";

export function PrintersPanel({
  api,
  snap,
  tr,
  onSaved,
}: {
  api: DesktopApi;
  snap: Snapshot;
  tr: (key: string) => string;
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
    <Card className="flex flex-col gap-3 p-4">
      <h3 className="text-base font-semibold">{tr("shell.settings.printers")}</h3>
      {printers.length === 0 ? <p>{tr("printers.empty")}</p> : null}
      <List>
        {printers.map((item) => (
          <ListItem key={item.id}>{`${item.name} ${item.kind} ${item.status}`}</ListItem>
        ))}
      </List>
      <Field label={tr("status.printers")}>
        <Select aria-label={tr("status.printers")} value={printer} onChange={(e) => setPrinter(e.target.value)}>
          {(printers.length > 0 ? printers.map((row) => row.name) : [printer || "Adisyon"]).map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={tr("printers.width")}>
        <Select aria-label={tr("printers.width")} value={width} onChange={(e) => setWidth(e.target.value)}>
          <option value="58">58</option>
          <option value="80">80</option>
        </Select>
      </Field>
      <Field label={tr("printers.page")}>
        <Select aria-label={tr("printers.page")} value={page} onChange={(e) => setPage(e.target.value)}>
          <option value="CP857">CP857</option>
          <option value="WPC1254">WPC1254</option>
          <option value="UTF-8">UTF-8</option>
        </Select>
      </Field>
      <Field label={tr("printers.addNet")}>
        <div className="flex gap-2">
          <Input aria-label={tr("printers.addNet")} value={host} onChange={(e) => setHost(e.target.value)} />
          <Input aria-label={`${tr("printers.addNet")} port`} value={String(port)} onChange={(e) => setPort(Number(e.target.value) || 0)} />
        </div>
      </Field>
      <Button kind="secondary" onClick={() => void api.listWindowsPrinters().then((names) => setWindows(names))}>
        {tr("printers.addUsb")}
      </Button>
      {windows.length > 0 ? (
        <Field label={tr("printers.bind")}>
          <Select aria-label={tr("printers.bind")} value={windows[0] ?? ""} onChange={(e) => void api.bindLocalPrinter(e.target.value, Number(width))}>
            {windows.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </Select>
        </Field>
      ) : null}
      <p>{tr("printers.routes")}</p>
      {routes.length === 0 ? <p>{tr("printers.routesEmpty")}</p> : null}
      <List>
        {routes.map((route, index) => (
          <ListItem key={`${route.printerId}-${index}`}>{`${route.documentType} ${route.station} → ${route.printerId} ×${route.copies}`}</ListItem>
        ))}
      </List>
      <p>{`${tr("printers.relay")}: ${snap.deviceId || "—"}`}</p>
      <Button
        kind="primary"
        onClick={() =>
          void api.printTestPage(printer, Number(width), page).then(async () => {
            await onSaved(tr("printers.sent"));
          })
        }
      >
        {tr("printers.test")}
      </Button>
    </Card>
  );
}

export function PrintersDialog(props: {
  api: DesktopApi;
  snap: Snapshot;
  tr: (key: string) => string;
  labels: { ok: string; cancel: string };
  onClose: () => void;
  onSaved: (notice: string) => Promise<void>;
}) {
  return <PrintersPanel api={props.api} snap={props.snap} tr={props.tr} onSaved={props.onSaved} />;
}
