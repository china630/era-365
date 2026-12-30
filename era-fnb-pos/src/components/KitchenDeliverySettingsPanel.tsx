"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import {
  CatalogField,
  PRIMARY_BUTTON_CLASS,
  showApiError,
  showSuccess,
} from "@era/satellite-kit/ui";
import { CARD_CLASS } from "@/lib/design-system";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { fnbCan } from "@/lib/auth/permission-check";

type DeliveryMode = "SCREEN" | "PRINT" | "BOTH";

type KitchenDeliveryState = {
  kitchenDeliveryMode: string;
  hasKitchenPrinter: boolean;
  hasKitchenModule: boolean;
  suggestedDefault: string;
};

type OutletPick = { id: string; code: string; name: string };

export default function KitchenDeliverySettingsPanel(props: { outlets: OutletPick[] }) {
  const t = useTranslations("admin.settings");
  const [outletId, setOutletId] = useState("");
  const [state, setState] = useState<KitchenDeliveryState | null>(null);
  const [draft, setDraft] = useState<DeliveryMode>("BOTH");
  const [canEdit, setCanEdit] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void fetch("/api/auth/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((me) => {
        setCanEdit(
          fnbCan(me, PERMISSIONS.SCREEN_ADMIN_SETTINGS) || fnbCan(me, PERMISSIONS.OUTLETS_MANAGE),
        );
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    const id = outletId || props.outlets[0]?.id || "";
    if (id && id !== outletId) setOutletId(id);
  }, [props.outlets, outletId]);

  const load = useCallback(async () => {
    if (!outletId) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/outlets/${outletId}/kitchen-delivery`);
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        showApiError(data, t("kitchenDeliveryLoadFailed"));
        setState(null);
        return;
      }
      const kdm = String(data?.kitchenDeliveryMode ?? "UNSET");
      const mode: DeliveryMode =
        kdm === "SCREEN" || kdm === "PRINT" || kdm === "BOTH" ? kdm : "BOTH";
      setState({
        kitchenDeliveryMode: kdm,
        hasKitchenPrinter: Boolean(data?.hasKitchenPrinter),
        hasKitchenModule: Boolean(data?.hasKitchenModule),
        suggestedDefault: String(data?.suggestedDefault ?? "BOTH"),
      });
      setDraft(mode);
    } finally {
      setLoading(false);
    }
  }, [outletId, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const modeOptions = () => {
    const opts: Array<{ value: DeliveryMode; label: string }> = [];
    if (state?.hasKitchenModule) {
      opts.push({ value: "SCREEN", label: t("kitchenDeliveryScreen") });
      opts.push({ value: "BOTH", label: t("kitchenDeliveryBoth") });
    }
    if (state?.hasKitchenPrinter) {
      opts.push({ value: "PRINT", label: t("kitchenDeliveryPrint") });
    }
    return opts;
  };

  async function save() {
    if (!outletId || !canEdit) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/outlets/${outletId}/kitchen-delivery`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kitchenDeliveryMode: draft }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        showApiError(data, t("kitchenDeliverySaveFailed"));
        return;
      }
      showSuccess(t("saved"));
      await load();
    } finally {
      setSaving(false);
    }
  }

  if (!canEdit && !state) return null;

  return (
    <div id="kitchen-delivery" className={`${CARD_CLASS} mt-6 space-y-4 p-4`}>
      <div>
        <h2 className="m-0 text-sm font-semibold text-[#2C3E50]">{t("kitchenDeliveryTitle")}</h2>
        <p className="m-0 mt-1 text-xs text-[#7F8C8D]">{t("kitchenDeliveryHint")}</p>
      </div>
      <CatalogField
        kind="ENTITY_REF"
        label={t("kitchenDeliveryOutlet")}
        options={props.outlets.map((o) => ({
          value: o.id,
          label: `${o.code} — ${o.name}`,
        }))}
        value={outletId}
        onChange={(next) => setOutletId(String(next ?? ""))}
      />
      {loading ? (
        <p className="text-sm text-[#7F8C8D]">{t("kitchenDeliveryLoading")}</p>
      ) : state ? (
        <>
          {state.kitchenDeliveryMode === "UNSET" ? (
            <p className="rounded border border-amber-500 bg-amber-50 px-3 py-2 text-sm text-amber-900">
              {t("kitchenDeliveryUnsetWarning", { suggested: state.suggestedDefault })}
            </p>
          ) : null}
          {!state.hasKitchenModule && !state.hasKitchenPrinter ? (
            <p className="text-sm text-[#C0392B]">{t("kitchenDeliveryNoCapabilities")}</p>
          ) : (
            <CatalogField
              kind="CLOSED_SMALL"
              label={t("kitchenDeliveryMode")}
              options={modeOptions()}
              value={draft}
              onChange={(next) => setDraft((String(next) as DeliveryMode) || "BOTH")}
            />
          )}
          {canEdit ? (
            <button
              type="button"
              className={`${PRIMARY_BUTTON_CLASS} max-w-xs`}
              disabled={saving || modeOptions().length === 0}
              onClick={() => void save()}
            >
              {t("save")}
            </button>
          ) : (
            <p className="text-xs text-[#7F8C8D]">{t("kitchenDeliveryReadOnly")}</p>
          )}
        </>
      ) : null}
    </div>
  );
}