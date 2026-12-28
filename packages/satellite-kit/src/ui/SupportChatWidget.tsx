"use client";

import { useEffect, useState } from "react";

export type SupportChatWidgetProps = {
  apiBase?: string | null;
  accessToken?: string | null;
  satellite?: string | null;
  locale?: "az" | "ru" | "en" | null;
};

type ChatMessage = { id: string; senderType: string; body: string };

const COPY = {
  az: {
    open: "Dəstək",
    title: "Dəstək mərkəzi",
    close: "Bağla",
    placeholder: "Sual və ya problem yazın",
    send: "Göndər",
    sending: "Göndərilir…",
    empty: "Mesaj hələ yoxdur.",
    unconfigured: "Bu tətbiqdə dəstək kanalı qoşulmayıb.",
    signIn: "Dəstəyə yazmaq üçün sessiyaya daxil olun.",
    error: "Mesaj göndərilmədi.",
  },
  ru: {
    open: "Поддержка",
    title: "Центр поддержки",
    close: "Закрыть",
    placeholder: "Напишите вопрос или проблему",
    send: "Отправить",
    sending: "Отправка…",
    empty: "Сообщений пока нет.",
    unconfigured: "Канал поддержки на этом приложении не подключён.",
    signIn: "Войдите в сессию, чтобы написать в поддержку.",
    error: "Сообщение не отправлено.",
  },
  en: {
    open: "Support",
    title: "Support center",
    close: "Close",
    placeholder: "Write a question or a problem",
    send: "Send",
    sending: "Sending…",
    empty: "No messages yet.",
    unconfigured: "Support is not connected on this app.",
    signIn: "Sign in to message support.",
    error: "The message was not sent.",
  },
} as const;

function readLocale(explicit?: string | null): keyof typeof COPY {
  const raw = (explicit || "az").toLowerCase().slice(0, 2);
  if (raw === "ru" || raw === "en") return raw;
  return "az";
}

function readSatellite(explicit?: string | null): string {
  if (explicit?.trim()) return explicit.trim().slice(0, 64);
  if (typeof document === "undefined") return "app";
  return (document.documentElement.getAttribute("data-era-satellite") || "app").slice(0, 64);
}

export function SupportChatWidget({
  apiBase,
  accessToken,
  satellite,
  locale,
}: SupportChatWidgetProps) {
  const [open, setOpen] = useState(false);
  const [documentLocale, setDocumentLocale] = useState<keyof typeof COPY | null>(null);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  useEffect(() => {
    if (locale) return;
    const raw = (document.documentElement.lang || "az").toLowerCase().slice(0, 2);
    setDocumentLocale(raw === "ru" || raw === "en" ? raw : "az");
  }, [locale]);
  const copy = COPY[locale ? readLocale(locale) : (documentLocale ?? "az")];
  const base = apiBase?.trim().replace(/\/$/, "") ?? "";
  const ready = Boolean(base && accessToken);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  async function send() {
    const body = draft.trim();
    if (!body || busy) return;
    if (!ready) {
      setError(true);
      return;
    }
    setBusy(true);
    setError(false);
    try {
      let id = conversationId;
      if (!id) {
        const created = await fetch(`${base}/v1/support/conversations`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify({
            satellite: readSatellite(satellite),
            pagePath: typeof window !== "undefined" ? window.location.pathname : "/",
            locale: readLocale(locale),
          }),
        });
        if (!created.ok) throw new Error("create");
        const row = (await created.json()) as { id?: string };
        if (!row.id) throw new Error("create");
        id = row.id;
        setConversationId(id);
      }
      const posted = await fetch(`${base}/v1/support/conversations/${id}/messages`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ body }),
      });
      if (!posted.ok) throw new Error("post");
      const result = (await posted.json()) as { userMessage?: ChatMessage; aiMessage?: ChatMessage };
      setMessages((prev) => [
        ...prev,
        ...(result.userMessage ? [result.userMessage] : []),
        ...(result.aiMessage ? [result.aiMessage] : []),
      ]);
      setDraft("");
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="pointer-events-none fixed bottom-24 right-4 z-[70] flex flex-col items-end gap-2 lg:bottom-6 lg:right-6">
      {open ? (
        <section
          className="pointer-events-auto flex max-h-[min(24rem,70vh)] w-[min(22rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-lg border border-[#D5DADF] bg-white shadow-lg"
          aria-label={copy.title}
          data-era-support-panel="true"
        >
          <div className="flex items-center justify-between border-b border-[#EBEDF0] px-3 py-2">
            <p className="text-[0.8125rem] font-semibold text-[#34495E]">{copy.title}</p>
            <button type="button" className="text-xs text-[#7F8C8D]" onClick={() => setOpen(false)}>
              {copy.close}
            </button>
          </div>
          <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-3 py-2">
            {!ready ? <p className="text-[0.8125rem] text-[#7F8C8D]">{base ? copy.signIn : copy.unconfigured}</p> : null}
            {ready && messages.length === 0 ? <p className="text-[0.8125rem] text-[#7F8C8D]">{copy.empty}</p> : null}
            {messages.map((message) => (
              <p
                key={message.id}
                className={
                  message.senderType === "USER"
                    ? "rounded-md bg-[#EAF3FB] px-2 py-1 text-[0.8125rem] text-[#34495E]"
                    : "rounded-md bg-[#F4F5F7] px-2 py-1 text-[0.8125rem] text-[#34495E]"
                }
              >
                {message.body}
              </p>
            ))}
            {error ? <p className="text-xs text-[#C0392B]">{copy.error}</p> : null}
          </div>
          <form
            className="flex gap-2 border-t border-[#EBEDF0] p-2"
            onSubmit={(event) => {
              event.preventDefault();
              void send();
            }}
          >
            <input
              className="min-w-0 flex-1 rounded-md border border-[#D5DADF] px-2 py-1 text-[0.8125rem] text-[#34495E]"
              value={draft}
              maxLength={4000}
              placeholder={copy.placeholder}
              aria-label={copy.placeholder}
              onChange={(event) => setDraft(event.target.value)}
            />
            <button type="submit" className="rounded-md bg-[#2980B9] px-3 py-1 text-[0.8125rem] text-white" disabled={busy}>
              {busy ? copy.sending : copy.send}
            </button>
          </form>
        </section>
      ) : null}
      <button
        type="button"
        className="pointer-events-auto rounded-full bg-[#2980B9] px-4 py-2 text-[0.8125rem] font-semibold text-white shadow-md"
        aria-expanded={open}
        aria-label={copy.open}
        data-era-support-launcher="true"
        onClick={() => setOpen((value) => !value)}
      >
        {copy.open}
      </button>
    </div>
  );
}
