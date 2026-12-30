"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import {
  parseWorkforceApiError,
  workforceFetch,
} from "../../lib/workforce-fetch";

type OutletRow = {
  commercialOutletId: string;
  code: string;
  name: string;
  status: string;
  assigned: boolean;
  isPrimary: boolean;
};

export function FnbStaffOutletsPanel(props: {
  employmentId: string;
  enabled: boolean;
}) {
  const t = useTranslations("workforce");
  const tc = useTranslations("common");
  const [rows, setRows] = useState<OutletRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<Set<string>>(new Set());
  const [primary, setPrimary] = useState<string>("");

  const load = useCallback(async () => {
    if (!props.enabled) return;
    const res = await workforceFetch(
      `employments/${props.employmentId}/fnb-outlets`,
    );
    if (!res.ok) {
      const parsed = await parseWorkforceApiError(res);
      setError(parsed.message);
      return;
    }
    const list = (await res.json()) as OutletRow[];
    setRows(list);
    const selected = new Set(list.filter((r) => r.assigned).map((r) => r.code));
    setDraft(selected);
    setPrimary(list.find((r) => r.isPrimary)?.code ?? [...selected][0] ?? "");
    setError(null);
  }, [props.enabled, props.employmentId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      const res = await workforceFetch(
        `employments/${props.employmentId}/fnb-outlets`,
        {
          method: "PUT",
          body: JSON.stringify({
            outletCodes: [...draft],
            primaryOutletCode: primary || [...draft][0],
          }),
        },
      );
      if (!res.ok) {
        const parsed = await parseWorkforceApiError(res);
        setError(parsed.message);
        return;
      }
      await load();
    } finally {
      setBusy(false);
    }
  }

  if (!props.enabled) return null;

  return (
    <fieldset className="rounded-lg border border-[#D5DADF] p-3">
      <legend className="px-1 text-[0.6875rem] font-medium uppercase tracking-wide text-[#7F8C8D]">
        {t("fnbOutletsLegend")}
      </legend>
      <p className="mb-2 text-xs text-[#7F8C8D]">{t("fnbOutletsRegistrationHint")}</p>
      {error ? <p className="mb-2 text-xs text-red-700">{error}</p> : null}
      {rows.length === 0 ? (
        <p className="text-xs text-[#7F8C8D]">{t("fnbOutletsEmpty")}</p>
      ) : (
        <ul className="space-y-2">
          {rows.map((row) => {
            const checked = draft.has(row.code);
            return (
              <li
                key={row.commercialOutletId}
                className="flex flex-wrap items-center gap-2 rounded-md border border-[#E8ECF0] px-3 py-2"
              >
                <label className="flex flex-1 cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => {
                      const next = new Set(draft);
                      if (next.has(row.code)) next.delete(row.code);
                      else next.add(row.code);
                      setDraft(next);
                      if (!next.has(primary) && next.size > 0) {
                        setPrimary([...next][0]!);
                      }
                    }}
                  />
                  <span className="font-medium">{row.name}</span>
                  <span className="text-xs text-[#7F8C8D]">{row.code}</span>
                </label>
                {checked ? (
                  <label className="flex items-center gap-1 text-xs">
                    <input
                      type="radio"
                      name="fnb-primary-outlet"
                      checked={primary === row.code}
                      onChange={() => setPrimary(row.code)}
                    />
                    {t("fnbOutletsPrimary")}
                  </label>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          className="rounded-md bg-[#2980B9] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
          disabled={busy || draft.size === 0}
          onClick={() => void save()}
        >
          {busy ? t("busy") : tc("save")}
        </button>
      </div>
    </fieldset>
  );
}