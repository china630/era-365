import { useEffect, useState } from "react";
import type { DesktopApi, Snapshot } from "../bindings/types";
import { Button, Card, Check, Field, Input, Select } from "../ui/primitives";
import { PrintersPanel } from "./PrintersDialog";
import { PrintQueuePanel } from "./PrintQueueDialog";
import { useAccessCardWedge } from "../domain/useAccessCardWedge";

const TABS = ["printers", "queue", "outbox", "connection", "prefs", "staff"] as const;

export function DevicesScreen({
  api,
  snap,
  tr,
  sound,
  scale,
  onSound,
  onScale,
  onReload,
  onNotice,
  initialTab,
}: {
  api: DesktopApi;
  snap: Snapshot;
  tr: (key: string) => string;
  sound: boolean;
  scale: number;
  onSound: (on: boolean) => void;
  onScale: (value: number) => void;
  onReload: () => Promise<void>;
  onNotice: (text: string) => void;
  initialTab?: (typeof TABS)[number];
}) {
  const [tab, setTab] = useState<(typeof TABS)[number]>(initialTab ?? "printers");
  const [manual, setManual] = useState("");
  const [staffRows, setStaffRows] = useState<{ id: string; fullName: string; hasAccessCard?: boolean; accessCardLast4?: string | null }[]>([]);
  const [bindId, setBindId] = useState("");
  useEffect(() => {
    if (tab !== "staff") return;
    void api.listStaff().then(setStaffRows);
  }, [api, tab]);
  useAccessCardWedge({
    enabled: Boolean(bindId) && snap.profile === "MANAGER",
    mode: "always",
    onCard: (payload) => {
      void api.bindStaffCard(bindId, payload).then(() => {
        setBindId("");
        return api.listStaff().then(setStaffRows);
      });
    },
  });
  useEffect(() => {
    if (initialTab) setTab(initialTab);
  }, [initialTab]);
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        {TABS.map((id) => (
          <button
            key={id}
            type="button"
            className={`min-h-14 rounded-lg px-4 text-[13px] font-semibold ${tab === id ? "bg-[#2980B9] text-white" : "border border-[#D5DADF] bg-white"}`}
            onClick={() => setTab(id)}
          >
            {tr(`devices.${id}`)}
          </button>
        ))}
      </div>
      {tab === "printers" ? <PrintersPanel api={api} snap={snap} tr={tr} onSaved={async (text) => { onNotice(text); await onReload(); }} /> : null}
      {tab === "queue" ? <PrintQueuePanel api={api} snap={snap} tr={tr} /> : null}
      {tab === "outbox" ? (
        <Card className="flex flex-col gap-3 p-4">
          <h3 className="text-base font-semibold">{tr("shell.devices.outbox")}</h3>
          <p>{snap.outbox === 0 ? tr("outbox.empty") : String(snap.outbox)}</p>
          <Button kind="primary" onClick={() => void api.retryOutbox().then(onReload)}>
            {tr("outbox.retry")}
          </Button>
        </Card>
      ) : null}
      {tab === "connection" ? (
        <Card className="flex max-w-xl flex-col gap-3 p-4">
          <h3 className="text-base font-semibold">{tr("shell.settings.connection")}</h3>
          <p>{snap.baseURL}</p>
          <Check label={tr("connection.tech")} checked={snap.technicalMode} onChange={(on) => void api.setTechnicalMode(on).then(onReload)} />
          {snap.technicalMode ? (
            <Field label={tr("connection.server")}>
              <Input aria-label={tr("connection.server")} value={manual} onChange={(e) => setManual(e.target.value)} />
            </Field>
          ) : (
            <p>{tr("connect.techRequired")}</p>
          )}
          <Button
            kind="secondary"
            onClick={() =>
              void api.checkForUpdates().then((update) => onNotice(update.available ? `${tr("update.available")}: ${update.version}` : tr("update.none")))
            }
          >
            {tr("shell.help.checkUpdate")}
          </Button>
          <Button
            kind="primary"
            disabled={snap.profile !== "MANAGER"}
            title={snap.profile !== "MANAGER" ? tr("update.manager") : tr("shell.help.applyUpdate")}
            onClick={() =>
              void api
                .applyUpdate()
                .then(() => onNotice(tr("update.applied")))
                .catch(() => onNotice(tr("update.none")))
            }
          >
            {tr("shell.help.applyUpdate")}
          </Button>
        </Card>
      ) : null}
      {tab === "prefs" ? (
        <Card className="flex max-w-xl flex-col gap-3 p-4">
          <h3 className="text-base font-semibold">{tr("shell.settings.program")}</h3>
          <Field label={tr("program.language")}>
            <Select aria-label={tr("program.language")} value={snap.language} onChange={(e) => void api.setLanguage(e.target.value).then(onReload)}>
              <option value="az">{tr("shell.lang.az")}</option>
              <option value="ru">{tr("shell.lang.ru")}</option>
              <option value="en">{tr("shell.lang.en")}</option>
            </Select>
          </Field>
          <Check label={tr("program.sound")} checked={sound} onChange={onSound} />
          <Field label={tr("program.scale")}>
            <Input
              aria-label={tr("program.scale")}
              type="number"
              min={100}
              max={150}
              value={scale}
              onChange={(e) => onScale(Math.min(150, Math.max(100, Number(e.target.value) || 100)))}
            />
          </Field>
        </Card>
      ) : null}
      {tab === "staff" ? (
        <Card className="flex flex-col gap-3 p-4">
          <h3 className="text-base font-semibold">{tr("devices.staff")}</h3>
          {snap.profile !== "MANAGER" ? <p>{tr("staff.manager")}</p> : null}
          {bindId ? <p className="font-medium text-[#2980B9]">{tr("staff.bindHint")}</p> : null}
          {staffRows.map((row) => (
            <div key={row.id} className="flex flex-wrap items-center gap-2">
              <span className="min-w-40">{row.fullName}</span>
              <span>{row.hasAccessCard ? `${tr("staff.bound")} · ${row.accessCardLast4 ?? ""}` : tr("staff.unbound")}</span>
              <Button
                kind="primary"
                disabled={snap.profile !== "MANAGER"}
                title={snap.profile !== "MANAGER" ? tr("staff.manager") : tr("staff.bind")}
                onClick={() => setBindId(row.id)}
              >
                {row.hasAccessCard ? tr("staff.rebind") : tr("staff.bind")}
              </Button>
              <Button
                kind="secondary"
                disabled={snap.profile !== "MANAGER" || !row.hasAccessCard}
                title={!row.hasAccessCard ? tr("staff.unbound") : tr("staff.revoke")}
                onClick={() => void api.revokeStaffCard(row.id).then(() => api.listStaff().then(setStaffRows))}
              >
                {tr("staff.revoke")}
              </Button>
            </div>
          ))}
        </Card>
      ) : null}
    </div>
  );
}
