"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import {
  MODAL_INPUT_CLASS,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
  showApiError,
  showSuccess,
} from "@era/satellite-kit/ui";
import {
  decideManagerRequest,
  fetchManagerRequests,
  withdrawManagerRequest,
} from "@/lib/api/manager-requests";
import { FnbApiError } from "@/lib/api/client";
import { bakuDateTimeDisplay } from "@era/satellite-kit/time";

type RequestRow = {
  id: string;
  operationType: string;
  status: string;
  reason?: string | null;
  createdAt: string;
  ticketId: string;
  authorStaffRosterId: string;
};

const TABS = ["pending", "approved", "rejected", "closed"] as const;

export default function ManagerRequestsScreen() {
  const t = useTranslations("newMode.managerRequests");
  const tc = useTranslations("common");
  const [tab, setTab] = useState<(typeof TABS)[number]>("pending");
  const [rows, setRows] = useState<RequestRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<RequestRow | null>(null);
  const [rejectComment, setRejectComment] = useState("");

  const tabLabel = (key: (typeof TABS)[number]) => {
    switch (key) {
      case "pending":
        return t("tabPending");
      case "approved":
        return t("tabApproved");
      case "rejected":
        return t("tabRejected");
      default:
        return t("tabClosed");
    }
  };

  const load = useCallback(async () => {
    setError(null);
    try {
      const { data } = await fetchManagerRequests(tab);
      setRows((data.requests as RequestRow[]) ?? []);
    } catch {
      setError(t("retry"));
    }
  }, [tab, t]);

  useEffect(() => {
    void load();
  }, [load]);

  async function approve(id: string) {
    setBusy(true);
    try {
      await decideManagerRequest(id, { approve: true });
      showSuccess(tc("success"));
      setSelected(null);
      await load();
    } catch (err) {
      const code = err instanceof FnbApiError ? err.body.code : undefined;
      showApiError(
        err instanceof FnbApiError ? err.body : {},
        code === "REQUEST_ALREADY_DECIDED" ? t("conflict") : tc("failed"),
      );
    } finally {
      setBusy(false);
    }
  }

  async function reject(id: string) {
    if (!rejectComment.trim()) {
      showApiError({ error: t("rejectComment") });
      return;
    }
    setBusy(true);
    try {
      await decideManagerRequest(id, { approve: false, comment: rejectComment.trim() });
      showSuccess(tc("success"));
      setSelected(null);
      setRejectComment("");
      await load();
    } catch (err) {
      showApiError(err instanceof FnbApiError ? err.body : {}, tc("failed"));
    } finally {
      setBusy(false);
    }
  }

  async function withdraw(id: string) {
    setBusy(true);
    try {
      await withdrawManagerRequest(id);
      await load();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col p-4">
      <h1 className="text-xl font-semibold">{t("title")}</h1>
      <div className="mt-3 flex flex-wrap gap-2">
        {TABS.map((key) => (
          <button
            key={key}
            type="button"
            className={`min-h-11 rounded-lg border px-3 text-sm font-semibold ${
              tab === key ? "border-[#2980B9] bg-[#EAF3FB]" : ""
            }`}
            onClick={() => setTab(key)}
          >
            {tabLabel(key)}
            {key === "pending" ? ` (${rows.length})` : ""}
          </button>
        ))}
      </div>
      {error ? (
        <button type="button" className={`${SECONDARY_BUTTON_CLASS} mt-3`} onClick={() => void load()}>
          {error}
        </button>
      ) : null}
      <ul className="mt-3 flex-1 list-none space-y-2 overflow-y-auto">
        {rows.length === 0 ? (
          <li className="text-sm text-[#7F8C8D]">{t("empty")}</li>
        ) : (
          rows.map((row) => (
            <li key={row.id}>
              <button
                type="button"
                className="flex w-full flex-col rounded border border-[#EBEDF0] px-3 py-2 text-left text-sm hover:bg-[#F4F6F7]"
                onClick={() => setSelected(row)}
              >
                <span className="font-semibold">{row.operationType}</span>
                <span className="text-xs text-[#7F8C8D]">
                  {bakuDateTimeDisplay(row.createdAt)} · {row.status}
                </span>
              </button>
            </li>
          ))
        )}
      </ul>
      {selected ? (
        <div className="mt-3 rounded border border-[#D5DADF] p-3">
          <p className="font-semibold">{selected.operationType}</p>
          {selected.reason ? <p className="text-sm">{selected.reason}</p> : null}
          {tab === "pending" ? (
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                className={PRIMARY_BUTTON_CLASS}
                disabled={busy}
                onClick={() => void approve(selected.id)}
              >
                {t("approve")}
              </button>
              <input
                className={`${MODAL_INPUT_CLASS} min-h-11 flex-1 text-sm`}
                placeholder={t("rejectComment")}
                value={rejectComment}
                maxLength={200}
                onChange={(e) => setRejectComment(e.target.value)}
              />
              <button
                type="button"
                className={SECONDARY_BUTTON_CLASS}
                disabled={busy}
                onClick={() => void reject(selected.id)}
              >
                {t("reject")}
              </button>
              <button
                type="button"
                className={SECONDARY_BUTTON_CLASS}
                disabled={busy}
                onClick={() => void withdraw(selected.id)}
              >
                {t("withdraw")}
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}