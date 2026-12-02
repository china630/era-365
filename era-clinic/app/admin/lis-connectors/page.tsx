"use client";

import { Fragment, useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import {
  CARD_CONTAINER_CLASS,
  CatalogField,
  DATA_TABLE_CLASS,
  DATA_TABLE_HEAD_ROW_CLASS,
  DATA_TABLE_TD_CLASS,
  DATA_TABLE_TH_LEFT_CLASS,
  DATA_TABLE_TR_CLASS,
  Field,
  FORM_STACK_CLASS,
  PageHeader,
  PRIMARY_BUTTON_CLASS,
  TEXT_MUTED_CLASS,
  showApiError,
  showSuccess,
} from "@era/satellite-kit/ui";

type CodeMapRow = {
  id?: string;
  deviceCode: string;
  analyteCode: string;
  serviceCode?: string | null;
  unitFactor?: number | null;
  unitOffset?: number | null;
  orderable?: boolean;
};

type DeviceRow = {
  id: string;
  name: string;
  active: boolean;
  sendMode: string;
  profileStatus?: string;
  applyStatus?: "applied" | "pending" | "error";
  runtimeState?: string | null;
  config: {
    transport?: string;
    addr?: string;
    allow?: string[];
    ack?: string;
    encoding?: string;
  } | null;
  codeMaps?: CodeMapRow[];
};

type ConnectorRow = {
  id: string;
  name: string;
  status: string;
  lastSeenAt: string | null;
  appVersion: string | null;
  printerName: string | null;
  pinnedVersion?: string | null;
  updateChannel?: string | null;
  updateStatus?: string | null;
  devices?: Array<{ id: string; name: string; active: boolean; sendMode: string }>;
};

const SEND_MODE_OPTIONS = [
  { value: "AUTO_SEND", label: "AUTO_SEND" },
  { value: "TECH_REVIEW", label: "TECH_REVIEW" },
  { value: "CAPTURE_ONLY", label: "CAPTURE_ONLY" },
  { value: "AUTO_PUBLISH", label: "AUTO_PUBLISH" },
];

const TRANSPORT_OPTIONS = [
  { value: "tcp-server", label: "tcp-server" },
  { value: "udp-server", label: "udp-server" },
];

function applyTone(status?: string): string {
  if (status === "applied") return "text-emerald-700";
  if (status === "error") return "text-red-700";
  return "text-amber-700";
}

export default function LisConnectorsAdminPage() {
  const t = useTranslations("lisConnectors");
  const tc = useTranslations("common");
  const [rows, setRows] = useState<ConnectorRow[]>([]);
  const [pairing, setPairing] = useState<{ pairingCode: string; connectorId: string } | null>(null);
  const [name, setName] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [devices, setDevices] = useState<DeviceRow[]>([]);
  const [edit, setEdit] = useState<DeviceRow | null>(null);
  const [codeMaps, setCodeMaps] = useState<CodeMapRow[]>([]);

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/lis-connectors");
    if (!res.ok) {
      showApiError(await res.json().catch(() => ({})));
      return;
    }
    const data = (await res.json()) as { connectors: ConnectorRow[] };
    setRows(data.connectors);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function loadDevices(connectorId: string) {
    const res = await fetch(`/api/admin/lis-connectors/${connectorId}/devices`);
    if (!res.ok) {
      showApiError(await res.json().catch(() => ({})));
      return;
    }
    const data = (await res.json()) as { devices: DeviceRow[] };
    setDevices(data.devices);
  }

  async function createConnector() {
    const res = await fetch("/api/admin/lis-connectors", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: name.trim() || "Lab PC" }),
    });
    if (!res.ok) {
      showApiError(await res.json().catch(() => ({})));
      return;
    }
    const data = (await res.json()) as { pairingCode: string; connectorId: string };
    setPairing({ pairingCode: data.pairingCode, connectorId: data.connectorId });
    showSuccess(tc("saved"));
    setName("");
    await load();
  }

  async function revoke(id: string) {
    const res = await fetch(`/api/admin/lis-connectors/${id}/revoke`, { method: "POST" });
    if (!res.ok) {
      showApiError(await res.json().catch(() => ({})));
      return;
    }
    showSuccess(tc("saved"));
    await load();
  }

  async function reissue(id: string) {
    const res = await fetch(`/api/admin/lis-connectors/${id}/pairing-code`, { method: "POST" });
    if (!res.ok) {
      showApiError(await res.json().catch(() => ({})));
      return;
    }
    const data = (await res.json()) as { pairingCode: string; connectorId: string };
    setPairing({ pairingCode: data.pairingCode, connectorId: data.connectorId });
    showSuccess(tc("saved"));
    await load();
  }

  function openEdit(d: DeviceRow) {
    setEdit({ ...d, config: d.config ?? {} });
    setCodeMaps(
      (d.codeMaps || []).map((m) => ({
        deviceCode: m.deviceCode,
        analyteCode: m.analyteCode,
        serviceCode: m.serviceCode ?? "",
        unitFactor: m.unitFactor ?? null,
        unitOffset: m.unitOffset ?? null,
        orderable: m.orderable !== false,
      })),
    );
  }

  async function saveDevice() {
    if (!edit) return;
    const res = await fetch(`/api/admin/lis-connectors/devices/${edit.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: edit.name,
        sendMode: edit.sendMode,
        active: edit.active,
        config: {
          transport: edit.config?.transport,
          addr: edit.config?.addr,
          allow: edit.config?.allow ?? [],
          ack: edit.config?.ack,
          encoding: edit.config?.encoding,
        },
        codeMaps: codeMaps.map((m) => ({
          deviceCode: m.deviceCode.trim(),
          analyteCode: m.analyteCode.trim(),
          serviceCode: m.serviceCode?.trim() || null,
          unitFactor: m.unitFactor ?? null,
          unitOffset: m.unitOffset ?? null,
          orderable: m.orderable !== false,
        })),
      }),
    });
    if (!res.ok) {
      showApiError(await res.json().catch(() => ({})));
      return;
    }
    showSuccess(tc("saved"));
    setEdit(null);
    if (expanded) await loadDevices(expanded);
    await load();
  }

  function applyLabel(status?: string): string {
    if (status === "applied") return t("applyApplied");
    if (status === "error") return t("applyError");
    return t("applyPending");
  }

  return (
    <main className="mx-auto w-full max-w-5xl space-y-6 p-6">
      <PageHeader title={t("title")} subtitle={t("subtitle")} />
      <section className={CARD_CONTAINER_CLASS}>
        <div className={FORM_STACK_CLASS}>
          <Field
            label={t("name")}
            preset="shortText"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <button type="button" className={PRIMARY_BUTTON_CLASS} onClick={() => void createConnector()}>
            {t("create")}
          </button>
          {pairing ? (
            <p className={TEXT_MUTED_CLASS}>
              {t("pairingCode")}: <strong>{pairing.pairingCode}</strong> ({pairing.connectorId})
            </p>
          ) : null}
          <p className={TEXT_MUTED_CLASS}>{t("reissueHint")}</p>
        </div>
      </section>
      <section className={DATA_TABLE_CLASS}>
        <table className="w-full text-sm">
          <thead>
            <tr className={DATA_TABLE_HEAD_ROW_CLASS}>
              <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("name")}</th>
              <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("status")}</th>
              <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("appVersion")}</th>
              <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("lastSeen")}</th>
              <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("printer")}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <Fragment key={row.id}>
                <tr className={DATA_TABLE_TR_CLASS}>
                  <td className={DATA_TABLE_TD_CLASS}>{row.name}</td>
                  <td className={DATA_TABLE_TD_CLASS}>{row.status}</td>
                  <td className={DATA_TABLE_TD_CLASS}>
                    {row.appVersion ?? "—"}
                    {row.updateStatus ? (
                      <span className={`${TEXT_MUTED_CLASS} ml-1`}>({row.updateStatus})</span>
                    ) : null}
                    <div className="mt-1 flex flex-wrap gap-1">
                      <CatalogField
                        kind="CLOSED_SMALL"
                        label={t("updateChannel")}
                        value={row.updateChannel || "stable"}
                        options={[
                          { value: "stable", label: "stable" },
                          { value: "beta", label: "beta" },
                        ]}
                        onChange={(v) => {
                          void fetch(`/api/admin/lis-connectors/${row.id}/update-prefs`, {
                            method: "PATCH",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ updateChannel: String(v) }),
                          }).then(() => load());
                        }}
                      />
                      <Field
                        label={t("pinnedVersion")}
                        preset="shortText"
                        value={row.pinnedVersion || ""}
                        onChange={(e) => {
                          const pinnedVersion = e.target.value;
                          setRows((prev) =>
                            prev.map((r) => (r.id === row.id ? { ...r, pinnedVersion } : r)),
                          );
                        }}
                      />
                      <button
                        type="button"
                        className={PRIMARY_BUTTON_CLASS}
                        onClick={() => {
                          void fetch(`/api/admin/lis-connectors/${row.id}/update-prefs`, {
                            method: "PATCH",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                              pinnedVersion: (row.pinnedVersion || "").trim() || null,
                            }),
                          }).then(() => load());
                        }}
                      >
                        {tc("save")}
                      </button>
                    </div>
                  </td>
                  <td className={DATA_TABLE_TD_CLASS}>{row.lastSeenAt?.slice(0, 19) ?? "—"}</td>
                  <td className={DATA_TABLE_TD_CLASS}>{row.printerName ?? "—"}</td>
                  <td className={`${DATA_TABLE_TD_CLASS} flex flex-wrap gap-2`}>
                    <button
                      type="button"
                      className={PRIMARY_BUTTON_CLASS}
                      onClick={() => {
                        const next = expanded === row.id ? null : row.id;
                        setExpanded(next);
                        if (next) void loadDevices(next);
                      }}
                    >
                      {t("devices")}
                    </button>
                    {row.status !== "REVOKED" ? (
                      <button type="button" className={PRIMARY_BUTTON_CLASS} onClick={() => void reissue(row.id)}>
                        {t("reissue")}
                      </button>
                    ) : null}
                    {row.status !== "REVOKED" ? (
                      <button type="button" className={PRIMARY_BUTTON_CLASS} onClick={() => void revoke(row.id)}>
                        {t("revoke")}
                      </button>
                    ) : null}
                  </td>
                </tr>
                {expanded === row.id ? (
                  <tr className={DATA_TABLE_TR_CLASS}>
                    <td colSpan={6} className={DATA_TABLE_TD_CLASS}>
                      <table className="w-full text-sm">
                        <thead>
                          <tr className={DATA_TABLE_HEAD_ROW_CLASS}>
                            <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("deviceName")}</th>
                            <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("sendMode")}</th>
                            <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("addr")}</th>
                            <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("transport")}</th>
                            <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("applyStatus")}</th>
                            <th />
                          </tr>
                        </thead>
                        <tbody>
                          {devices.map((d) => (
                            <tr key={d.id} className={DATA_TABLE_TR_CLASS}>
                              <td className={DATA_TABLE_TD_CLASS}>{d.name}</td>
                              <td className={DATA_TABLE_TD_CLASS}>{d.sendMode}</td>
                              <td className={DATA_TABLE_TD_CLASS}>{d.config?.addr ?? "—"}</td>
                              <td className={DATA_TABLE_TD_CLASS}>{d.config?.transport ?? "—"}</td>
                              <td className={`${DATA_TABLE_TD_CLASS} ${applyTone(d.applyStatus)}`}>
                                {applyLabel(d.applyStatus)}
                                {d.runtimeState ? (
                                  <span className={`${TEXT_MUTED_CLASS} ml-1`}>({d.runtimeState})</span>
                                ) : null}
                              </td>
                              <td className={DATA_TABLE_TD_CLASS}>
                                <button type="button" className={PRIMARY_BUTTON_CLASS} onClick={() => openEdit(d)}>
                                  {tc("edit")}
                                </button>
                              </td>
                            </tr>
                          ))}
                          {devices.length === 0 ? (
                            <tr>
                              <td colSpan={6} className={`${DATA_TABLE_TD_CLASS} ${TEXT_MUTED_CLASS}`}>
                                {t("noDevices")}
                              </td>
                            </tr>
                          ) : null}
                        </tbody>
                      </table>
                    </td>
                  </tr>
                ) : null}
              </Fragment>
            ))}
          </tbody>
        </table>
      </section>

      {edit ? (
        <section className={CARD_CONTAINER_CLASS}>
          <div className={FORM_STACK_CLASS}>
            <h3 className="text-base font-semibold">{t("editDevice")}</h3>
            <Field label={t("deviceName")} preset="shortText" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />
            <CatalogField
              kind="CLOSED_SMALL"
              label={t("sendMode")}
              value={edit.sendMode}
              options={SEND_MODE_OPTIONS}
              onChange={(v) => setEdit({ ...edit, sendMode: String(v) })}
            />
            <CatalogField
              kind="CLOSED_SMALL"
              label={t("transport")}
              value={edit.config?.transport || "tcp-server"}
              options={TRANSPORT_OPTIONS}
              onChange={(v) => setEdit({ ...edit, config: { ...edit.config, transport: String(v) } })}
            />
            <Field
              label={t("addr")}
              preset="shortText"
              value={edit.config?.addr || ""}
              onChange={(e) => setEdit({ ...edit, config: { ...edit.config, addr: e.target.value } })}
            />
            <Field
              label={t("allow")}
              preset="shortText"
              value={(edit.config?.allow || []).join(", ")}
              onChange={(e) =>
                setEdit({
                  ...edit,
                  config: {
                    ...edit.config,
                    allow: e.target.value.split(",").map((x) => x.trim()).filter(Boolean),
                  },
                })
              }
            />
            <Field
              label={t("ack")}
              preset="shortText"
              value={edit.config?.ack || ""}
              onChange={(e) => setEdit({ ...edit, config: { ...edit.config, ack: e.target.value } })}
            />
            <Field
              label={t("encoding")}
              preset="shortText"
              value={edit.config?.encoding || ""}
              onChange={(e) => setEdit({ ...edit, config: { ...edit.config, encoding: e.target.value } })}
            />

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-sm font-semibold">{t("codeMap")}</h4>
                <button
                  type="button"
                  className={PRIMARY_BUTTON_CLASS}
                  onClick={() =>
                    setCodeMaps((prev) => [
                      ...prev,
                      { deviceCode: "", analyteCode: "", serviceCode: "", orderable: true },
                    ])
                  }
                >
                  {t("codeMapAdd")}
                </button>
              </div>
              {codeMaps.length === 0 ? <p className={TEXT_MUTED_CLASS}>{t("codeMapEmpty")}</p> : null}
              {codeMaps.map((row, idx) => (
                <div key={idx} className="grid grid-cols-1 gap-2 md:grid-cols-5">
                  <Field
                    label={t("deviceCode")}
                    preset="shortText"
                    value={row.deviceCode}
                    onChange={(e) =>
                      setCodeMaps((prev) => prev.map((r, i) => (i === idx ? { ...r, deviceCode: e.target.value } : r)))
                    }
                  />
                  <Field
                    label={t("analyteCode")}
                    preset="shortText"
                    value={row.analyteCode}
                    onChange={(e) =>
                      setCodeMaps((prev) => prev.map((r, i) => (i === idx ? { ...r, analyteCode: e.target.value } : r)))
                    }
                  />
                  <Field
                    label={t("serviceCode")}
                    preset="shortText"
                    value={row.serviceCode || ""}
                    onChange={(e) =>
                      setCodeMaps((prev) => prev.map((r, i) => (i === idx ? { ...r, serviceCode: e.target.value } : r)))
                    }
                  />
                  <label className="flex items-end gap-2 pb-2 text-sm">
                    <input
                      type="checkbox"
                      checked={row.orderable !== false}
                      onChange={(e) =>
                        setCodeMaps((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, orderable: e.target.checked } : r)),
                        )
                      }
                    />
                    {t("orderable")}
                  </label>
                  <button
                    type="button"
                    className={PRIMARY_BUTTON_CLASS}
                    onClick={() => setCodeMaps((prev) => prev.filter((_, i) => i !== idx))}
                  >
                    {t("codeMapRemove")}
                  </button>
                </div>
              ))}
            </div>

            <div className="flex gap-2">
              <button type="button" className={PRIMARY_BUTTON_CLASS} onClick={() => void saveDevice()}>
                {tc("save")}
              </button>
              <button type="button" className={PRIMARY_BUTTON_CLASS} onClick={() => setEdit(null)}>
                {tc("cancel")}
              </button>
            </div>
          </div>
        </section>
      ) : null}
    </main>
  );
}
