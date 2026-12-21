"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import {
  CARD_CONTAINER_CLASS,
  MODAL_INPUT_CLASS,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
} from "@era/satellite-kit/ui";
import { cpAdminFetch } from "@/lib/cp-admin-fetch";

type PseoRow = {
  id: string;
  cluster: string;
  slug: string;
  locale: string;
  status: string;
  metaTitle: string;
  metaDescription: string;
  h1: string;
  lead: string;
  canonicalPath: string;
  content: unknown;
  seedLocked: boolean;
  sortOrder: number;
};

const CLUSTERS = ["", "compare", "integrations", "use-cases"] as const;
const LOCALES = ["", "az", "ru", "en"] as const;
const STATUSES = ["", "DRAFT", "PUBLISHED", "ARCHIVED"] as const;

export default function SuperAdminPseoPage() {
  const t = useTranslations("superAdmin.pseo");
  const [items, setItems] = useState<PseoRow[]>([]);
  const [cluster, setCluster] = useState("");
  const [locale, setLocale] = useState("");
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [draft, setDraft] = useState<PseoRow | null>(null);
  const [contentText, setContentText] = useState("{}");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const selected = useMemo(
    () => items.find((row) => row.id === selectedId) ?? null,
    [items, selectedId],
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams();
    if (cluster) params.set("cluster", cluster);
    if (locale) params.set("locale", locale);
    if (status) params.set("status", status);
    if (q.trim()) params.set("q", q.trim());
    const res = await cpAdminFetch(`pseo?${params.toString()}`);
    if (!res.ok) {
      setError(t("loadFailed"));
      setLoading(false);
      return;
    }
    const body = (await res.json()) as { items?: PseoRow[] };
    setItems(body.items ?? []);
    setLoading(false);
  }, [cluster, locale, status, q, t]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!selected) {
      setDraft(null);
      return;
    }
    setDraft(selected);
    setContentText(JSON.stringify(selected.content ?? {}, null, 2));
  }, [selected]);

  async function save() {
    if (!draft) return;
    setBusy(true);
    setError(null);
    setMsg(null);
    let content: unknown;
    try {
      content = JSON.parse(contentText);
    } catch {
      setError(t("badJson"));
      setBusy(false);
      return;
    }
    const res = await cpAdminFetch(`pseo/${encodeURIComponent(draft.id)}`, {
      method: "PATCH",
      body: JSON.stringify({
        metaTitle: draft.metaTitle,
        metaDescription: draft.metaDescription,
        h1: draft.h1,
        lead: draft.lead,
        canonicalPath: draft.canonicalPath,
        content,
        sortOrder: draft.sortOrder,
        status: draft.status,
      }),
    });
    setBusy(false);
    if (!res.ok) {
      setError(t("saveFailed"));
      return;
    }
    setMsg(t("saveOk"));
    await load();
  }

  async function setPageStatus(next: "publish" | "unpublish" | "archive") {
    if (!draft) return;
    setBusy(true);
    setError(null);
    const res = await cpAdminFetch(`pseo/${encodeURIComponent(draft.id)}/${next}`, {
      method: "POST",
    });
    setBusy(false);
    if (!res.ok) {
      setError(t("saveFailed"));
      return;
    }
    setMsg(t("saveOk"));
    await load();
  }

  async function sync(force: boolean) {
    setBusy(true);
    setError(null);
    const res = await cpAdminFetch(`pseo/sync${force ? "?force=1" : ""}`, {
      method: "POST",
    });
    setBusy(false);
    if (!res.ok) {
      setError(t("saveFailed"));
      return;
    }
    setMsg(t("syncOk"));
    await load();
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="m-0 text-xl font-semibold text-[#34495E]">{t("title")}</h1>
        <p className="mt-1 text-sm text-[#5A6A75]">{t("hint")}</p>
      </div>

      <div className={`${CARD_CONTAINER_CLASS} grid gap-3 p-4 md:grid-cols-5`}>
        <label className="text-sm text-[#34495E]">
          {t("cluster")}
          <select
            className={`${MODAL_INPUT_CLASS} mt-1`}
            value={cluster}
            onChange={(e) => setCluster(e.target.value)}
          >
            {CLUSTERS.map((c) => (
              <option key={c || "all"} value={c}>
                {c || t("all")}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm text-[#34495E]">
          {t("locale")}
          <select
            className={`${MODAL_INPUT_CLASS} mt-1`}
            value={locale}
            onChange={(e) => setLocale(e.target.value)}
          >
            {LOCALES.map((c) => (
              <option key={c || "all"} value={c}>
                {c || t("all")}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm text-[#34495E]">
          {t("status")}
          <select
            className={`${MODAL_INPUT_CLASS} mt-1`}
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            {STATUSES.map((c) => (
              <option key={c || "all"} value={c}>
                {c || t("all")}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm text-[#34495E] md:col-span-2">
          {t("search")}
          <input
            className={`${MODAL_INPUT_CLASS} mt-1`}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
      </div>

      <div className="flex flex-wrap gap-2">
        <button type="button" className={SECONDARY_BUTTON_CLASS} onClick={() => void load()}>
          {t("reload")}
        </button>
        <button
          type="button"
          className={SECONDARY_BUTTON_CLASS}
          disabled={busy}
          onClick={() => void sync(false)}
        >
          {t("sync")}
        </button>
        <button
          type="button"
          className={SECONDARY_BUTTON_CLASS}
          disabled={busy}
          title={t("syncForceHint")}
          onClick={() => void sync(true)}
        >
          {t("syncForce")}
        </button>
      </div>

      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      {msg ? <p className="text-sm text-green-700">{msg}</p> : null}
      {loading ? <p className="text-sm text-[#5A6A75]">{t("loading")}</p> : null}

      <div className="grid gap-4 lg:grid-cols-[minmax(16rem,22rem)_1fr]">
        <div className={`${CARD_CONTAINER_CLASS} max-h-[40rem] overflow-y-auto p-2`}>
          {items.length === 0 && !loading ? (
            <p className="p-3 text-sm text-[#5A6A75]">{t("empty")}</p>
          ) : (
            <ul className="m-0 list-none p-0">
              {items.map((row) => (
                <li key={row.id}>
                  <button
                    type="button"
                    className={`w-full rounded-lg px-3 py-2 text-left text-sm ${
                      row.id === selectedId ? "bg-[#EBF5FB] text-[#2471A3]" : "text-[#34495E]"
                    }`}
                    onClick={() => setSelectedId(row.id)}
                  >
                    <span className="block font-medium">{row.h1}</span>
                    <span className="block text-xs text-[#5A6A75]">
                      {row.cluster} · {row.locale} · {row.status}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className={`${CARD_CONTAINER_CLASS} space-y-3 p-4`}>
          {!draft ? (
            <p className="text-sm text-[#5A6A75]">{t("select")}</p>
          ) : (
            <>
              <p className="m-0 text-xs text-[#5A6A75]">
                {draft.cluster}/{draft.slug}/{draft.locale}
                {draft.seedLocked ? ` · ${t("locked")}` : ""}
              </p>
              <label className="block text-sm">
                {t("metaTitle")}
                <input
                  className={`${MODAL_INPUT_CLASS} mt-1`}
                  value={draft.metaTitle}
                  onChange={(e) => setDraft({ ...draft, metaTitle: e.target.value })}
                />
              </label>
              <label className="block text-sm">
                {t("metaDescription")}
                <textarea
                  className={`${MODAL_INPUT_CLASS} mt-1 min-h-[4rem]`}
                  value={draft.metaDescription}
                  onChange={(e) => setDraft({ ...draft, metaDescription: e.target.value })}
                />
              </label>
              <label className="block text-sm">
                {t("h1")}
                <input
                  className={`${MODAL_INPUT_CLASS} mt-1`}
                  value={draft.h1}
                  onChange={(e) => setDraft({ ...draft, h1: e.target.value })}
                />
              </label>
              <label className="block text-sm">
                {t("lead")}
                <textarea
                  className={`${MODAL_INPUT_CLASS} mt-1 min-h-[5rem]`}
                  value={draft.lead}
                  onChange={(e) => setDraft({ ...draft, lead: e.target.value })}
                />
              </label>
              <label className="block text-sm">
                {t("content")}
                <textarea
                  className={`${MODAL_INPUT_CLASS} mt-1 min-h-[12rem] font-mono text-xs`}
                  value={contentText}
                  onChange={(e) => setContentText(e.target.value)}
                />
              </label>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className={PRIMARY_BUTTON_CLASS}
                  disabled={busy}
                  onClick={() => void save()}
                >
                  {t("save")}
                </button>
                <button
                  type="button"
                  className={SECONDARY_BUTTON_CLASS}
                  disabled={busy}
                  onClick={() => void setPageStatus("publish")}
                >
                  {t("publish")}
                </button>
                <button
                  type="button"
                  className={SECONDARY_BUTTON_CLASS}
                  disabled={busy}
                  onClick={() => void setPageStatus("unpublish")}
                >
                  {t("unpublish")}
                </button>
                <button
                  type="button"
                  className={SECONDARY_BUTTON_CLASS}
                  disabled={busy}
                  onClick={() => void setPageStatus("archive")}
                >
                  {t("archive")}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
