"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { bakuDateTimeDisplay } from "@era/satellite-kit/time";
import {
  CARD_CONTAINER_CLASS,
  DATA_TABLE_CLASS,
  DATA_TABLE_HEAD_ROW_CLASS,
  DATA_TABLE_TD_CLASS,
  DATA_TABLE_TH_LEFT_CLASS,
  DATA_TABLE_TR_CLASS,
  DATA_TABLE_VIEWPORT_CLASS,
  GHOST_BUTTON_CLASS,
  MODAL_INPUT_CLASS,
  PRIMARY_BUTTON_CLASS,
} from "@era/satellite-kit/ui";
import { orchFetch } from "@/lib/orch-api";
import { useAuth } from "@/lib/auth-context";

type Conversation = {
  id: string;
  channel: string;
  status: string;
  category: string;
  satellite: string | null;
  locale: string | null;
  updatedAt: string;
};

type SupportItem = {
  id: string;
  type: string;
  title: string;
  status: string;
  severity: string;
  impactScore: number;
  reportCount: number;
  orgCount: number;
  satellite: string | null;
};

type HourlyReport = {
  id: string;
  periodStart: string;
  periodEnd: string;
  summaryMarkdown: string;
  newBugsCount: number;
  newFeaturesCount: number;
  criticalCount: number;
};

const TABS = ["conversations", "items", "reports"] as const;
const CONVERSATION_STATUSES = ["OPEN", "WAITING", "RESOLVED", "CLOSED"];
const CATEGORIES = ["QUESTION", "BUG", "FEATURE", "CRITICAL_INCIDENT"];
const ITEM_STATUSES = ["NEW", "TRIAGED", "PLANNED", "IN_PROGRESS", "DONE", "REJECTED", "DUPLICATE"];

export default function SupportCenterPage() {
  const t = useTranslations("supportCenter");
  const { token } = useAuth();
  const [tab, setTab] = useState<(typeof TABS)[number]>("conversations");
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [items, setItems] = useState<SupportItem[]>([]);
  const [reports, setReports] = useState<HourlyReport[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [reply, setReply] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!token) return;
    setError(null);
    const [cRes, iRes, rRes] = await Promise.all([
      orchFetch("/v1/support/admin/conversations", { token }),
      orchFetch("/v1/support/admin/items", { token }),
      orchFetch("/v1/support/admin/reports", { token }),
    ]);
    if (!cRes.ok || !iRes.ok || !rRes.ok) {
      setError(t("loadFailed"));
      return;
    }
    setConversations((await cRes.json()) as Conversation[]);
    setItems((await iRes.json()) as SupportItem[]);
    setReports((await rRes.json()) as HourlyReport[]);
  }, [token, t]);

  useEffect(() => {
    void load();
  }, [load]);

  async function patchConversation(id: string, patch: { status?: string; category?: string }) {
    if (!token) return;
    setError(null);
    const res = await orchFetch(`/v1/support/admin/conversations/${id}`, {
      method: "PATCH",
      token,
      body: JSON.stringify(patch),
    });
    if (!res.ok) {
      setError(t("loadFailed"));
      return;
    }
    setMessage(t("saved"));
    await load();
  }

  async function patchItem(id: string, status: string) {
    if (!token) return;
    setError(null);
    const res = await orchFetch(`/v1/support/admin/items/${id}`, {
      method: "PATCH",
      token,
      body: JSON.stringify({ status }),
    });
    if (!res.ok) {
      setError(t("loadFailed"));
      return;
    }
    setMessage(t("saved"));
    await load();
  }

  async function sendReply() {
    if (!token || !selectedId || !reply.trim()) return;
    setBusy(true);
    setError(null);
    const res = await orchFetch(`/v1/support/admin/conversations/${selectedId}/reply`, {
      method: "POST",
      token,
      body: JSON.stringify({ body: reply.trim() }),
    });
    setBusy(false);
    if (!res.ok) {
      setError(t("loadFailed"));
      return;
    }
    const payload = (await res.json()) as { delivery?: { mode?: string } };
    setMessage(`${t("saved")} ${t("delivery")}: ${payload.delivery?.mode ?? ""}`);
    setReply("");
    await load();
  }

  async function generate() {
    if (!token) return;
    setBusy(true);
    setError(null);
    const res = await orchFetch("/v1/support/admin/reports/generate", { method: "POST", token });
    setBusy(false);
    if (!res.ok) {
      setError(t("loadFailed"));
      return;
    }
    setMessage(t("saved"));
    setTab("reports");
    await load();
  }

  const selected = conversations.find((row) => row.id === selectedId) ?? null;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold leading-7 text-[#34495E]">{t("title")}</h1>
        <p className="text-[0.8125rem] text-[#7F8C8D]">{t("subtitle")}</p>
      </div>
      {error ? <p className="text-[0.8125rem] text-[#C0392B]">{error}</p> : null}
      {message ? <p className="text-[0.8125rem] text-[#1E8449]">{message}</p> : null}
      <div className="flex flex-wrap gap-2">
        {TABS.map((key) => (
          <button
            key={key}
            type="button"
            className={tab === key ? PRIMARY_BUTTON_CLASS : GHOST_BUTTON_CLASS}
            onClick={() => setTab(key)}
          >
            {t(key === "conversations" ? "tabConversations" : key === "items" ? "tabItems" : "tabReports")}
          </button>
        ))}
        <button type="button" className={GHOST_BUTTON_CLASS} disabled={busy} onClick={() => void generate()}>
          {busy ? t("generating") : t("generate")}
        </button>
      </div>

      {tab === "conversations" ? (
        <div className={`${CARD_CONTAINER_CLASS} flex min-h-0 flex-col gap-3 p-3`}>
          <div className={DATA_TABLE_VIEWPORT_CLASS}>
            <table className={DATA_TABLE_CLASS}>
              <thead>
                <tr className={DATA_TABLE_HEAD_ROW_CLASS}>
                  <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("channel")}</th>
                  <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("status")}</th>
                  <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("category")}</th>
                  <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("satellite")}</th>
                </tr>
              </thead>
              <tbody>
                {conversations.length === 0 ? (
                  <tr className={DATA_TABLE_TR_CLASS}>
                    <td className={DATA_TABLE_TD_CLASS} colSpan={4}>{t("emptyConversations")}</td>
                  </tr>
                ) : conversations.map((row) => (
                  <tr key={row.id} className={DATA_TABLE_TR_CLASS}>
                    <td className={DATA_TABLE_TD_CLASS}>
                      <button type="button" className="text-[#2980B9]" onClick={() => setSelectedId(row.id)}>
                        {row.channel}
                      </button>
                    </td>
                    <td className={DATA_TABLE_TD_CLASS}>
                      <select
                        className={MODAL_INPUT_CLASS}
                        value={row.status}
                        aria-label={t("status")}
                        onChange={(event) => void patchConversation(row.id, { status: event.target.value })}
                      >
                        {CONVERSATION_STATUSES.map((status) => (
                          <option key={status} value={status}>{status}</option>
                        ))}
                      </select>
                    </td>
                    <td className={DATA_TABLE_TD_CLASS}>
                      <select
                        className={MODAL_INPUT_CLASS}
                        value={row.category}
                        aria-label={t("category")}
                        onChange={(event) => void patchConversation(row.id, { category: event.target.value })}
                      >
                        {CATEGORIES.map((category) => (
                          <option key={category} value={category}>{category}</option>
                        ))}
                      </select>
                    </td>
                    <td className={DATA_TABLE_TD_CLASS}>{row.satellite ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {selected ? (
            <form
              className="flex gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                void sendReply();
              }}
            >
              <input
                className={MODAL_INPUT_CLASS}
                value={reply}
                maxLength={4000}
                placeholder={t("reply")}
                aria-label={t("reply")}
                onChange={(event) => setReply(event.target.value)}
              />
              <button type="submit" className={PRIMARY_BUTTON_CLASS} disabled={busy || !reply.trim()}>
                {t("send")}
              </button>
            </form>
          ) : null}
        </div>
      ) : null}

      {tab === "items" ? (
        <div className={`${CARD_CONTAINER_CLASS} ${DATA_TABLE_VIEWPORT_CLASS}`}>
          <table className={DATA_TABLE_CLASS}>
            <thead>
              <tr className={DATA_TABLE_HEAD_ROW_CLASS}>
                <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("type")}</th>
                <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("summary")}</th>
                <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("status")}</th>
                <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("severity")}</th>
                <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("impact")}</th>
                <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("reports")}</th>
                <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("orgs")}</th>
              </tr>
            </thead>
            <tbody>
              {items.length === 0 ? (
                <tr className={DATA_TABLE_TR_CLASS}>
                  <td className={DATA_TABLE_TD_CLASS} colSpan={7}>{t("emptyItems")}</td>
                </tr>
              ) : items.map((row) => (
                <tr key={row.id} className={DATA_TABLE_TR_CLASS}>
                  <td className={DATA_TABLE_TD_CLASS}>{row.type}</td>
                  <td className={DATA_TABLE_TD_CLASS}>{row.title}</td>
                  <td className={DATA_TABLE_TD_CLASS}>
                    <select
                      className={MODAL_INPUT_CLASS}
                      value={row.status}
                      aria-label={t("status")}
                      onChange={(event) => void patchItem(row.id, event.target.value)}
                    >
                      {ITEM_STATUSES.map((status) => (
                        <option key={status} value={status}>{status}</option>
                      ))}
                    </select>
                  </td>
                  <td className={DATA_TABLE_TD_CLASS}>{row.severity}</td>
                  <td className={DATA_TABLE_TD_CLASS}>{row.impactScore}</td>
                  <td className={DATA_TABLE_TD_CLASS}>{row.reportCount}</td>
                  <td className={DATA_TABLE_TD_CLASS}>{row.orgCount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {tab === "reports" ? (
        <div className="flex flex-col gap-3">
          {reports.length === 0 ? <p className="text-[0.8125rem] text-[#7F8C8D]">{t("emptyReports")}</p> : null}
          {reports.map((row) => (
            <article key={row.id} className={`${CARD_CONTAINER_CLASS} p-3`}>
              <p className="text-[0.8125rem] font-semibold text-[#34495E]">
                {bakuDateTimeDisplay(row.periodStart)} – {bakuDateTimeDisplay(row.periodEnd)}
              </p>
              <p className="text-xs text-[#7F8C8D]">
                {t("tabItems")}: {row.newBugsCount} / {row.newFeaturesCount} · {row.criticalCount}
              </p>
              <pre className="mt-2 whitespace-pre-wrap text-[0.8125rem] text-[#34495E]">{row.summaryMarkdown}</pre>
            </article>
          ))}
        </div>
      ) : null}
    </div>
  );
}
