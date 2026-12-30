"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { CARD_CLASS } from "@/lib/design-system";
import { PRIMARY_BUTTON_CLASS, showApiError, showSuccess } from "@era/satellite-kit/ui";

type WaiterLine = {
  id: string;
  description: string;
  qty: number;
  kitchenStatus: string;
  firedAt?: string | null;
  doneAt?: string | null;
  courseNumber: number;
  ticket: {
    id: string;
    waiterLabel?: string | null;
    table?: { code: string } | null;
    outlet: { code: string; name: string };
  };
};

export default function GarsonPage() {
  const t = useTranslations("kds");
  const [lines, setLines] = useState<WaiterLine[]>([]);
  const [loading, setLoading] = useState(true);
  const [scope, setScope] = useState<"mine" | "all">("mine");
  const [tab, setTab] = useState<"ready" | "prep" | "active">("ready");
  const [offline, setOffline] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch(
      `/api/waiter/kitchen-lines?scope=${scope}&tab=${tab}`,
    );
    setOffline(!res.ok && res.status === 0);
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      if (res.status !== 0) showApiError(data, t("garsonLoadFailed"));
      setLoading(false);
      return;
    }
    const list = Array.isArray(data?.lines) ? (data.lines as WaiterLine[]) : [];
    setLines(list);
    setLoading(false);
  }, [scope, tab, t]);

  useEffect(() => {
    setLoading(true);
    void load();
    const timer = setInterval(() => void load(), 15000);
    return () => clearInterval(timer);
  }, [load]);

  async function serve(lineIds: string[]) {
    const res = await fetch("/api/waiter/kitchen-lines/serve", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lineIds }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      showApiError(data, t("garsonAckFailed"));
      return;
    }
    showSuccess(t("garsonAckOk"));
    await load();
  }

  return (
    <div className="space-y-4 p-4">
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/floor" className="text-sm font-medium text-[#2980B9] underline">
          {t("garsonBackFloor")}
        </Link>
        <h1 className="text-xl font-semibold text-[#2C3E50]">{t("garsonTitle")}</h1>
      </div>
      <p className="text-sm text-[#7F8C8D]">{t("garsonHint")}</p>
      {offline ? (
        <p className="rounded border border-amber-500 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          {t("garsonOffline")}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {(["mine", "all"] as const).map((s) => (
          <button
            key={s}
            type="button"
            className={`rounded border px-3 py-1 text-sm ${scope === s ? "border-[#2980B9] bg-[#2980B9] text-white" : "border-[#BDC3C7]"}`}
            onClick={() => setScope(s)}
          >
            {t(s === "mine" ? "garsonScopeMine" : "garsonScopeAll")}
          </button>
        ))}
        {(["ready", "prep", "active"] as const).map((tb) => (
          <button
            key={tb}
            type="button"
            className={`rounded border px-3 py-1 text-sm ${tab === tb ? "border-[#27AE60] bg-[#27AE60] text-white" : "border-[#BDC3C7]"}`}
            onClick={() => setTab(tb)}
          >
            {t(`garsonTab_${tb}`)}
          </button>
        ))}
      </div>
      {loading ? (
        <p className="text-sm text-[#7F8C8D]">…</p>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {lines.length === 0 ? (
            <p className={`${CARD_CLASS} col-span-full p-4 text-sm text-[#7F8C8D]`}>
              {tab === "ready" ? t("garsonEmpty") : t("garsonEmptyActive")}
            </p>
          ) : null}
          {lines.map((line) => (
            <div key={line.id} className={`${CARD_CLASS} border-l-4 border-[#27AE60] p-4`}>
              <p className="text-xs uppercase text-[#7F8C8D]">
                {line.ticket.table?.code ?? "—"} · {line.ticket.outlet.code}
              </p>
              <p className="mt-1 text-lg font-semibold text-[#2C3E50]">
                {line.qty}× {line.description}
              </p>
              <p className="text-xs text-[#7F8C8D]">
                {line.kitchenStatus}
                {line.courseNumber > 1 ? ` · ${t("garsonCourse")} ${line.courseNumber}` : ""}
              </p>
              {line.kitchenStatus === "DONE" ? (
                <button
                  type="button"
                  disabled={offline}
                  className={`${PRIMARY_BUTTON_CLASS} mt-3 min-h-14 w-full`}
                  onClick={() => void serve([line.id])}
                >
                  {t("garsonAck")}
                </button>
              ) : null}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}