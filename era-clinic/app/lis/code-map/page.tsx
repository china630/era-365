"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import {
  CARD_CONTAINER_CLASS,
  DATA_TABLE_CLASS,
  DATA_TABLE_HEAD_ROW_CLASS,
  DATA_TABLE_TD_CLASS,
  DATA_TABLE_TH_LEFT_CLASS,
  DATA_TABLE_TR_CLASS,
  EraListFilterBar,
  EraListWorkspace,
  Field,
  FilterChips,
  LIST_PAGE_SHELL_CLASS,
  PageHeader,
  TEXT_MUTED_CLASS,
  showApiError,
} from "@era/satellite-kit/ui";

type TenantMapRow = {
  id: string;
  deviceId: string;
  deviceName: string;
  testName?: string | null;
  deviceCode: string;
  analyteCode: string;
  deviceUnit?: string | null;
  unitFactor?: number | null;
  needsReview?: boolean;
  state: string;
  source: "tenant";
  serviceCode?: string | null;
};

type PlatformAliasRow = {
  id: string;
  vendor: string;
  model: string;
  protocol: string;
  deviceCode: string | null;
  deviceNameNorm: string | null;
  analyteCode: string;
  status: string;
  source: "platform";
};

type AnalyteOption = { code: string; labelAz: string; labelEn: string };
type TemplateSummary = { key: string; version: string; vendor: string; model: string; codes: number; needsReview: number };
type OrgDevice = { id: string; name: string; vendor?: string | null; model?: string | null };

type Draft = {
  id?: string;
  deviceId: string;
  deviceCode: string;
  analyteCode: string;
  deviceUnit: string;
  unitFactor: string;
  deviceName: string;
  needsReview: boolean;
};

function stateChipClass(state: string): string {
  const s = state.toUpperCase();
  if (s === "CONFIRMED" || s === "ACTIVE") return "bg-emerald-500/10 text-emerald-800";
  if (s === "DRAFT" || s === "PENDING" || s === "PROPOSED") return "bg-amber-500/10 text-amber-800";
  if (s === "REJECTED" || s === "INACTIVE" || s === "IGNORED") return "bg-red-500/10 text-red-800";
  return "bg-slate-500/10 text-slate-700";
}

const emptyDraft = (): Draft => ({
  deviceId: "",
  deviceCode: "",
  analyteCode: "",
  deviceUnit: "",
  unitFactor: "",
  deviceName: "",
  needsReview: false,
});

export default function LisCodeMapPage() {
  const t = useTranslations("lis");
  const tc = useTranslations("common");
  const [tenantMaps, setTenantMaps] = useState<TenantMapRow[]>([]);
  const [aliases, setAliases] = useState<PlatformAliasRow[]>([]);
  const [analytes, setAnalytes] = useState<AnalyteOption[]>([]);
  const [templates, setTemplates] = useState<TemplateSummary[]>([]);
  const [devices, setDevices] = useState<OrgDevice[]>([]);
  const [q, setQ] = useState("");
  const [analyteQ, setAnalyteQ] = useState("");
  const [loading, setLoading] = useState(false);
  const [mapTab, setMapTab] = useState<"tenant" | "platform">("tenant");
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [templateKey, setTemplateKey] = useState("");
  const [templateDeviceId, setTemplateDeviceId] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [mapsRes, aliasesRes, tplRes] = await Promise.all([
        fetch("/api/admin/lis-code-maps"),
        fetch("/api/admin/lis-analyte-aliases?limit=200"),
        fetch("/api/admin/lis-code-map-templates"),
      ]);
      if (!mapsRes.ok) {
        showApiError(await mapsRes.json().catch(() => ({})));
        return;
      }
      if (!aliasesRes.ok) {
        showApiError(await aliasesRes.json().catch(() => ({})));
        return;
      }
      const mapsBody = (await mapsRes.json()) as { maps?: TenantMapRow[] };
      const aliasesBody = (await aliasesRes.json()) as { aliases?: PlatformAliasRow[] };
      setTenantMaps((mapsBody.maps ?? []).map((m) => ({ ...m, source: "tenant" as const })));
      setAliases((aliasesBody.aliases ?? []).map((a) => ({ ...a, source: "platform" as const })));
      if (tplRes.ok) {
        const body = (await tplRes.json()) as { templates?: TemplateSummary[]; devices?: OrgDevice[] };
        setTemplates(body.templates ?? []);
        setDevices(body.devices ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const run = async () => {
      if (analyteQ.trim().length < 2) {
        setAnalytes([]);
        return;
      }
      const res = await fetch(
        `/api/admin/diagnostic-catalog/analyte-dictionary?q=${encodeURIComponent(analyteQ)}&limit=20`,
      );
      if (!res.ok) return;
      const data = await res.json();
      setAnalytes(
        (data.items ?? data ?? []).map((a: { code: string; labelAz: string; labelEn: string }) => ({
          code: a.code,
          labelAz: a.labelAz,
          labelEn: a.labelEn,
        })),
      );
    };
    void run();
  }, [analyteQ]);

  const filteredMaps = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return tenantMaps;
    return tenantMaps.filter((row) =>
      [row.deviceCode, row.analyteCode, row.deviceName, row.testName ?? "", row.state, row.serviceCode ?? "", row.deviceUnit ?? ""]
        .join(" ")
        .toLowerCase()
        .includes(needle),
    );
  }, [tenantMaps, q]);

  const filteredAliases = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return aliases;
    return aliases.filter((row) =>
      [row.deviceCode ?? "", row.deviceNameNorm ?? "", row.analyteCode, row.vendor, row.model, row.status]
        .join(" ")
        .toLowerCase()
        .includes(needle),
    );
  }, [aliases, q]);

  async function saveDraft() {
    if (!draft.deviceId || !draft.deviceCode || !draft.analyteCode) return;
    setBusy(true);
    setNotice("");
    try {
      const res = await fetch("/api/admin/lis-code-maps", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          deviceId: draft.deviceId,
          deviceCode: draft.deviceCode,
          analyteCode: draft.analyteCode,
          deviceUnit: draft.deviceUnit || null,
          deviceName: draft.deviceName || null,
          unitFactor: draft.unitFactor.trim() === "" ? null : Number(draft.unitFactor),
          needsReview: draft.needsReview,
        }),
      });
      if (!res.ok) {
        showApiError(await res.json().catch(() => ({})));
        return;
      }
      setDraft(emptyDraft());
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function removeRow(id: string) {
    if (!window.confirm(t("deleteConfirm"))) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/lis-code-maps/${encodeURIComponent(id)}`, { method: "DELETE" });
      if (!res.ok) {
        showApiError(await res.json().catch(() => ({})));
        return;
      }
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function applyTemplate() {
    if (!templateDeviceId || !templateKey) return;
    setBusy(true);
    setNotice("");
    try {
      const res = await fetch("/api/admin/lis-code-maps/apply-template", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ deviceId: templateDeviceId, templateKey }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        showApiError(body);
        return;
      }
      setNotice(t("applyTemplateOk"));
      await load();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={LIST_PAGE_SHELL_CLASS}>
      <PageHeader title={t("codeMapTitle")} subtitle={t("codeMapHint")} />
      <EraListWorkspace
        filter={
          <EraListFilterBar
            resetLabel={tc("filterReset")}
            onReset={() => {
              setQ("");
              setAnalyteQ("");
              setAnalytes([]);
              setMapTab("tenant");
              setDraft(emptyDraft());
            }}
          >
            <FilterChips
              value={mapTab}
              onChange={(id) => setMapTab(id as "tenant" | "platform")}
              items={[
                { id: "tenant", label: t("tenantMapsTitle") },
                { id: "platform", label: t("platformAliasesTitle") },
              ]}
            />
            <Field label={t("mapSearch")} preset="shortText" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("mapSearchPlaceholder")} />
            <Field
              label={t("analyteSearch")}
              preset="shortText"
              value={analyteQ}
              onChange={(e) => setAnalyteQ(e.target.value)}
              placeholder={t("analyteSearchPlaceholder")}
            />
            {analyteQ.trim().length >= 2 ? (
              <div className="col-span-full rounded-md border border-[#D5DADF] bg-white px-3 py-2">
                {analytes.length === 0 ? (
                  <p className={`text-[0.8125rem] ${TEXT_MUTED_CLASS}`}>{t("analyteSearchEmpty")}</p>
                ) : (
                  <ul className="max-h-32 space-y-1 overflow-y-auto text-[0.8125rem]">
                    {analytes.map((a) => (
                      <li key={a.code}>
                        <button
                          type="button"
                          className="text-left"
                          onClick={() => {
                            setDraft((d) => ({ ...d, analyteCode: a.code }));
                            setAnalyteQ(a.code);
                          }}
                        >
                          <span className="font-medium">{a.code}</span>
                          <span className={`ml-2 ${TEXT_MUTED_CLASS}`}>{a.labelAz || a.labelEn}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ) : null}
          </EraListFilterBar>
        }
        table={
          <div className={CARD_CONTAINER_CLASS}>
            {mapTab === "tenant" ? (
              <div className="space-y-3 p-3">
                <div className="flex flex-wrap items-end gap-2">
                  <label className="text-[0.8125rem]">
                    {t("pickDevice")}
                    <select
                      className="mt-1 block rounded-md border border-[#D5DADF] px-2 py-1"
                      value={templateDeviceId}
                      onChange={(e) => setTemplateDeviceId(e.target.value)}
                    >
                      <option value="">{t("pickDevice")}</option>
                      {devices.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                          {d.model ? ` · ${d.model}` : ""}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-[0.8125rem]">
                    {t("pickTemplate")}
                    <select
                      className="mt-1 block rounded-md border border-[#D5DADF] px-2 py-1"
                      value={templateKey}
                      onChange={(e) => setTemplateKey(e.target.value)}
                    >
                      <option value="">{t("pickTemplate")}</option>
                      {templates.map((tpl) => (
                        <option key={tpl.key} value={tpl.key}>
                          {tpl.vendor} {tpl.model} ({tpl.codes})
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="button"
                    className="rounded-md bg-[#0B3A5B] px-3 py-1.5 text-[0.8125rem] text-white disabled:opacity-50"
                    disabled={busy || !templateDeviceId || !templateKey}
                    onClick={() => void applyTemplate()}
                  >
                    {t("applyTemplate")}
                  </button>
                  {notice ? <span className="text-[0.8125rem] text-emerald-800">{notice}</span> : null}
                </div>
                <div className="flex flex-wrap items-end gap-2">
                  <label className="text-[0.8125rem]">
                    {t("device")}
                    <select
                      className="mt-1 block rounded-md border border-[#D5DADF] px-2 py-1"
                      value={draft.deviceId}
                      onChange={(e) => setDraft((d) => ({ ...d, deviceId: e.target.value }))}
                    >
                      <option value="">{t("pickDevice")}</option>
                      {devices.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <Field label={t("deviceCode")} preset="shortText" value={draft.deviceCode} onChange={(e) => setDraft((d) => ({ ...d, deviceCode: e.target.value }))} />
                  <Field label={t("analyte")} preset="shortText" value={draft.analyteCode} onChange={(e) => setDraft((d) => ({ ...d, analyteCode: e.target.value }))} />
                  <Field label={t("deviceUnit")} preset="shortText" value={draft.deviceUnit} onChange={(e) => setDraft((d) => ({ ...d, deviceUnit: e.target.value }))} />
                  <Field label={t("unitFactor")} preset="shortText" value={draft.unitFactor} onChange={(e) => setDraft((d) => ({ ...d, unitFactor: e.target.value }))} />
                  <label className="flex items-center gap-1 text-[0.8125rem]">
                    <input
                      type="checkbox"
                      checked={draft.needsReview}
                      onChange={(e) => setDraft((d) => ({ ...d, needsReview: e.target.checked }))}
                    />
                    {t("needsReview")}
                  </label>
                  <button
                    type="button"
                    className="rounded-md border border-[#D5DADF] px-3 py-1.5 text-[0.8125rem] disabled:opacity-50"
                    disabled={busy}
                    onClick={() => void saveDraft()}
                  >
                    {draft.id ? t("saveRow") : t("addRow")}
                  </button>
                </div>
              </div>
            ) : null}
            <table className={DATA_TABLE_CLASS}>
              <thead>
                <tr className={DATA_TABLE_HEAD_ROW_CLASS}>
                  {mapTab === "tenant" ? (
                    <>
                      <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("device")}</th>
                      <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("deviceCode")}</th>
                      <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("analyte")}</th>
                      <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("deviceUnit")}</th>
                      <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("unitFactor")}</th>
                      <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("state")}</th>
                      <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("source")}</th>
                    </>
                  ) : (
                    <>
                      <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("vendorModel")}</th>
                      <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("deviceCode")}</th>
                      <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("analyte")}</th>
                      <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("state")}</th>
                      <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("source")}</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr className={DATA_TABLE_TR_CLASS}>
                    <td colSpan={7} className={`${DATA_TABLE_TD_CLASS} ${TEXT_MUTED_CLASS}`}>
                      {tc("loading")}
                    </td>
                  </tr>
                ) : mapTab === "tenant" ? (
                  filteredMaps.length === 0 ? (
                    <tr className={DATA_TABLE_TR_CLASS}>
                      <td colSpan={7} className={`${DATA_TABLE_TD_CLASS} ${TEXT_MUTED_CLASS}`}>
                        {t("codeMapEmpty")}
                      </td>
                    </tr>
                  ) : (
                    filteredMaps.map((row) => (
                      <tr key={row.id} className={DATA_TABLE_TR_CLASS}>
                        <td className={DATA_TABLE_TD_CLASS}>{row.deviceName}</td>
                        <td className={DATA_TABLE_TD_CLASS}>
                          {row.deviceCode}
                          {row.testName && row.testName !== row.deviceCode ? (
                            <span className={`ml-1 ${TEXT_MUTED_CLASS}`}>{row.testName}</span>
                          ) : null}
                        </td>
                        <td className={DATA_TABLE_TD_CLASS}>{row.analyteCode}</td>
                        <td className={DATA_TABLE_TD_CLASS}>{row.deviceUnit || "—"}</td>
                        <td className={DATA_TABLE_TD_CLASS}>{row.unitFactor ?? "—"}</td>
                        <td className={DATA_TABLE_TD_CLASS}>
                          <span className={`inline-flex rounded-md px-2 py-0.5 text-xs ${stateChipClass(row.state)}`}>
                            {row.needsReview ? t("needsReview") : row.state}
                          </span>
                          <button type="button" className="ml-2 text-xs underline" onClick={() => setDraft({
                            id: row.id,
                            deviceId: row.deviceId,
                            deviceCode: row.deviceCode,
                            analyteCode: row.analyteCode,
                            deviceUnit: row.deviceUnit ?? "",
                            unitFactor: row.unitFactor == null ? "" : String(row.unitFactor),
                            deviceName: row.testName ?? "",
                            needsReview: Boolean(row.needsReview),
                          })}>
                            {t("editRow")}
                          </button>
                          <button type="button" className="ml-2 text-xs underline" onClick={() => void removeRow(row.id)}>
                            {t("deleteRow")}
                          </button>
                        </td>
                        <td className={DATA_TABLE_TD_CLASS}>{t("sourceTenant")}</td>
                      </tr>
                    ))
                  )
                ) : filteredAliases.length === 0 ? (
                  <tr className={DATA_TABLE_TR_CLASS}>
                    <td colSpan={5} className={`${DATA_TABLE_TD_CLASS} ${TEXT_MUTED_CLASS}`}>
                      {t("platformAliasesEmpty")}
                    </td>
                  </tr>
                ) : (
                  filteredAliases.map((row) => (
                    <tr key={row.id} className={DATA_TABLE_TR_CLASS}>
                      <td className={DATA_TABLE_TD_CLASS}>
                        {row.vendor} / {row.model}
                        <span className={`ml-2 ${TEXT_MUTED_CLASS}`}>{row.protocol}</span>
                      </td>
                      <td className={DATA_TABLE_TD_CLASS}>{row.deviceCode ?? row.deviceNameNorm ?? "—"}</td>
                      <td className={DATA_TABLE_TD_CLASS}>{row.analyteCode}</td>
                      <td className={DATA_TABLE_TD_CLASS}>
                        <span className={`inline-flex rounded-md px-2 py-0.5 text-xs ${stateChipClass(row.status)}`}>
                          {row.status}
                        </span>
                      </td>
                      <td className={DATA_TABLE_TD_CLASS}>{t("sourcePlatform")}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        }
      />
    </div>
  );
}
