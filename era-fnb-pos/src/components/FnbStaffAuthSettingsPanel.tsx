"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import {
  CARD_CONTAINER_CLASS,
  CatalogField,
  PRIMARY_BUTTON_CLASS,
  showApiError,
  showSuccess,
} from "@era/satellite-kit/ui";
import type { StaffAuthMode } from "@/lib/staff-auth-mode-shared";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { fnbCan } from "@/lib/auth/permission-check";

type OutletPick = { id: string; code: string; name: string };

export default function FnbStaffAuthSettingsPanel(props: { outlets: OutletPick[] }) {
  const t = useTranslations("admin.settings");
  const [outletId, setOutletId] = useState("");
  const [mode, setMode] = useState<StaffAuthMode>("card_or_pin");
  const [scopeOrg, setScopeOrg] = useState(true);
  const [canEdit, setCanEdit] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void fetch("/api/auth/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((me) => setCanEdit(fnbCan(me, PERMISSIONS.SCREEN_ADMIN_SETTINGS)))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    const id = outletId || props.outlets[0]?.id || "";
    if (id && id !== outletId) setOutletId(id);
  }, [props.outlets, outletId]);

  const load = useCallback(async () => {
    const q = scopeOrg || !outletId ? "" : `?outletId=${encodeURIComponent(outletId)}`;
    const res = await fetch(`/api/admin/fnb-settings${q}`);
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      showApiError(data, t("staffAuthLoadFailed"));
      return;
    }
    const raw = data?.settings?.["staff.authMode"];
    if (raw === "card_and_pin" || raw === "card_or_pin") setMode(raw);
  }, [outletId, scopeOrg, t]);

  useEffect(() => {
    void load();
  }, [load]);

  async function save() {
    setSaving(true);
    try {
      const res = await fetch("/api/admin/fnb-settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          outletId: scopeOrg ? null : outletId || null,
          "staff.authMode": mode,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        showApiError(data, t("save"));
        return;
      }
      showSuccess(t("saved"));
      void load();
    } finally {
      setSaving(false);
    }
  }

  if (!canEdit) return null;

  return (
    <div className={`${CARD_CONTAINER_CLASS} mt-6 space-y-3`}>
      <h2 className="m-0 text-sm font-semibold text-[#2C3E50]">{t("staffAuthTitle")}</h2>
      <p className="m-0 text-xs text-[#7F8C8D]">{t("staffAuthHint")}</p>
      <CatalogField
        kind="CLOSED_SMALL"
        label={t("staffAuthScope")}
        options={[
          { value: "org", label: t("staffAuthScopeOrg") },
          { value: "outlet", label: t("staffAuthScopeOutlet") },
        ]}
        value={scopeOrg ? "org" : "outlet"}
        onChange={(next) => setScopeOrg(String(next) === "org")}
      />
      {!scopeOrg ? (
        <CatalogField
          kind="SEARCHABLE"
          label={t("outletName")}
          options={props.outlets.map((o) => ({
            value: o.id,
            label: `${o.code} — ${o.name}`,
          }))}
          value={outletId}
          onChange={(next) => setOutletId(String(next ?? ""))}
        />
      ) : null}
      <CatalogField
        kind="CLOSED_SMALL"
        label={t("staffAuthMode")}
        options={[
          { value: "card_or_pin", label: t("staffAuthModeCardOrPin") },
          { value: "card_and_pin", label: t("staffAuthModeCardAndPin") },
        ]}
        value={mode}
        onChange={(next) => {
          const v = String(next ?? "");
          if (v === "card_or_pin" || v === "card_and_pin") setMode(v);
        }}
      />
      <button type="button" className={PRIMARY_BUTTON_CLASS} disabled={saving} onClick={() => void save()}>
        {t("save")}
      </button>
    </div>
  );
}