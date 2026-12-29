"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import {
  CARD_CONTAINER_CLASS,
  MODAL_CHECKBOX_CLASS,
  MODAL_INPUT_CLASS,
  MODAL_TEXTAREA_CLASS,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
} from "@era/satellite-kit/ui";
import { cpAdminFetch } from "@/lib/cp-admin-fetch";

type ScopeId =
  | "global"
  | "clinic"
  | "hotel"
  | "fnb"
  | "finance"
  | "crm"
  | "hr"
  | "warehouse"
  | "procurement";

type State = {
  scopes: Record<ScopeId, boolean>;
  message: { az: string; ru: string; en: string };
  estimatedEndAt: string | null;
};

const SCOPE_IDS: ScopeId[] = [
  "global",
  "clinic",
  "hotel",
  "fnb",
  "finance",
  "crm",
  "hr",
  "warehouse",
  "procurement",
];

export default function PlatformMaintenancePage() {
  const t = useTranslations("superAdmin.maintenance");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [bypassOk, setBypassOk] = useState(false);
  const [state, setState] = useState<State | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await cpAdminFetch("maintenance");
    if (res.ok) {
      const data = (await res.json()) as State;
      setState(data);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function save() {
    if (!state) return;
    setSaving(true);
    setSaved(false);
    const res = await cpAdminFetch("maintenance", {
      method: "POST",
      body: JSON.stringify({
        scopes: state.scopes,
        message: state.message,
        estimatedEndAt: state.estimatedEndAt,
      }),
    });
    if (res.ok) {
      const data = (await res.json()) as State;
      setState(data);
      setSaved(true);
    }
    setSaving(false);
  }

  async function issueBypass() {
    setBypassOk(false);
    const res = await cpAdminFetch("maintenance/bypass-cookie", { method: "POST" });
    if (res.ok) setBypassOk(true);
  }

  if (loading && !state) {
    return <p className="text-sm text-[#7F8C8D]">{t("loading")}</p>;
  }
  if (!state) {
    return <p className="text-sm text-red-600">{t("loading")}</p>;
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold text-[#34495E]">{t("title")}</h1>
        <p className="mt-1 text-sm text-[#7F8C8D]">{t("subtitle")}</p>
      </div>

      <div className={`${CARD_CONTAINER_CLASS} space-y-4 p-4`}>
        <h2 className="text-sm font-medium text-[#34495E]">{t("scopesTitle")}</h2>
        <div className="grid gap-2 sm:grid-cols-2">
          {SCOPE_IDS.map((id) => (
            <label key={id} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className={MODAL_CHECKBOX_CLASS}
                checked={Boolean(state.scopes[id])}
                onChange={(e) =>
                  setState({
                    ...state,
                    scopes: { ...state.scopes, [id]: e.target.checked },
                  })
                }
              />
              {t(`scopes.${id}`)}
            </label>
          ))}
        </div>

        <label className="block text-sm">
          {t("messageAz")}
          <textarea
            className={`${MODAL_TEXTAREA_CLASS} mt-1 block min-h-[4rem] w-full`}
            value={state.message.az}
            onChange={(e) =>
              setState({ ...state, message: { ...state.message, az: e.target.value } })
            }
          />
        </label>
        <label className="block text-sm">
          {t("messageRu")}
          <textarea
            className={`${MODAL_TEXTAREA_CLASS} mt-1 block min-h-[4rem] w-full`}
            value={state.message.ru}
            onChange={(e) =>
              setState({ ...state, message: { ...state.message, ru: e.target.value } })
            }
          />
        </label>
        <label className="block text-sm">
          {t("messageEn")}
          <textarea
            className={`${MODAL_TEXTAREA_CLASS} mt-1 block min-h-[4rem] w-full`}
            value={state.message.en}
            onChange={(e) =>
              setState({ ...state, message: { ...state.message, en: e.target.value } })
            }
          />
        </label>
        <label className="block text-sm">
          {t("estimatedEnd")}
          <input
            className={`${MODAL_INPUT_CLASS} mt-1 block w-full max-w-md`}
            value={state.estimatedEndAt ?? ""}
            onChange={(e) =>
              setState({
                ...state,
                estimatedEndAt: e.target.value.trim() === "" ? null : e.target.value,
              })
            }
          />
        </label>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={PRIMARY_BUTTON_CLASS}
            disabled={saving}
            onClick={() => void save()}
          >
            {saving ? t("saving") : t("save")}
          </button>
          <button
            type="button"
            className={SECONDARY_BUTTON_CLASS}
            onClick={() => void issueBypass()}
          >
            {t("bypass")}
          </button>
        </div>
        {saved ? <p className="text-sm text-emerald-700">{t("saved")}</p> : null}
        {bypassOk ? <p className="text-sm text-emerald-700">{t("bypassDone")}</p> : null}
      </div>
    </div>
  );
}