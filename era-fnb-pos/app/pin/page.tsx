"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import type { Locale } from "@era/i18n-common";
import {
  AuthPublicShell,
  AUTH_FIELD_GROUP_CLASS,
  AUTH_FIELD_LABEL_CLASS,
  AUTH_FORM_STACK_CLASS,
  FORM_INPUT_CLASS,
  LINK_ACCENT_CLASS,
  MODAL_FOOTER_PRIMARY_CLASS,
  PublicLegalFooter,
  showApiError,
  StaffLoginOrgNoField,
  useStaffLoginOrgNo,
  usePlatformLinks,
  persistLoginOrgNo,
} from "@era/satellite-kit/ui";
import PinPad from "@/components/access-card/PinPad";
import { useAccessCardWedge } from "@/components/access-card/useAccessCardWedge";
import OutletTileGrid from "@/components/outlet/OutletTileGrid";
import type { StaffAuthMode } from "@/lib/staff-auth-mode";
import { isCardAndPinMode } from "@/lib/staff-auth-mode";

type OutletChip = { id: string; code: string; name: string; shapeHint?: string | null };

function PinForm() {
  const search = useSearchParams();
  const tAuth = useTranslations("auth");
  const tLogin = useTranslations("login");
  const t = useTranslations("pin");
  const { links } = usePlatformLinks();
  const tOut = useTranslations("selectOutlet");
  const locale = useLocale() as Locale;
  const [phase, setPhase] = useState<"loading" | "pair" | "outlets" | "signin">("loading");
  const [outlets, setOutlets] = useState<OutletChip[]>([]);
  const [outletId, setOutletId] = useState("");
  const [staffLogin, setStaffLogin] = useState("");
  const [pin, setPin] = useState("");
  const [loginId, setLoginId] = useState("");
  const [password, setPassword] = useState("");
  const { orgNo, setOrgNo, hostBound } = useStaffLoginOrgNo(search);
  const [busy, setBusy] = useState(false);
  const [staffAuthMode, setStaffAuthMode] = useState<StaffAuthMode>("card_or_pin");
  const [pendingCard, setPendingCard] = useState("");

  useEffect(() => {
    void fetch("/api/auth/terminal")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        const mode = data?.staffAuthMode;
        if (mode === "card_and_pin" || mode === "card_or_pin") setStaffAuthMode(mode);
        if (data?.bound) {
          setPhase("signin");
          return;
        }
        setPhase("pair");
      })
      .catch(() => setPhase("pair"));
  }, []);

  const cardAndPin = isCardAndPinMode(staffAuthMode);

  function pinError(body: { error?: string } | null, status: number) {
    if (body?.error === "PIN_LOCKED" || status === 429) return t("locked");
    if (body?.error === "TERMINAL_REQUIRED") return t("terminalRequired");
    if (body?.error === "TERMINAL_BIND_DENIED") return t("bindDenied");
    if (body?.error === "STAFF_INACTIVE") return t("inactive");
    if (body?.error === "CARD_UNKNOWN") return t("unknownCard");
    if (body?.error === "PIN_REQUIRED") return t("pinRequiredAfterCard");
    if (body?.error === "CARD_REQUIRED") return t("cardRequired");
    if (body?.error === "INVALID_LOGIN_OR_PIN") return t("invalidLoginOrPin");
    if (status === 401) return t("invalidLoginOrPin");
    return t("invalidLoginOrPin");
  }

  async function bindTerminal(nextOutletId?: string) {
    const org = orgNo.trim();
    const res = await fetch("/api/auth/terminal", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        login: loginId,
        password,
        orgNo: org || undefined,
        ...(nextOutletId ? { outletId: nextOutletId } : {}),
      }),
    });
    const body = (await res.json().catch(() => null)) as {
      error?: string;
      bound?: boolean;
      needOutlet?: boolean;
      outlets?: OutletChip[];
    } | null;
    if (!res.ok) {
      showApiError(body, pinError(body, res.status));
      return;
    }
    if (body?.needOutlet && Array.isArray(body.outlets)) {
      setOutlets(body.outlets);
      if (body.outlets.length === 1) {
        await bindTerminal(body.outlets[0]!.id);
        return;
      }
      setPhase("outlets");
      return;
    }
    if (!body?.bound) {
      showApiError(body, pinError(body, res.status));
      return;
    }
    if (org) persistLoginOrgNo(org);
    setPassword("");
    setPhase("signin");
  }

  async function pair(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await bindTerminal(outletId || undefined);
    } finally {
      setBusy(false);
    }
  }

  async function enterWithPin() {
    if (cardAndPin) {
      if (!pendingCard) {
        showApiError({ error: t("cardRequired") });
        return;
      }
      await enterWithCard(pendingCard);
      return;
    }
    const login = staffLogin.trim();
    if (!login) {
      showApiError({ error: t("loginRequired") });
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/auth/pin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ login, pin }),
      });
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) {
        showApiError(body, pinError(body, res.status));
        setPin("");
        return;
      }
      window.location.href = "/floor";
    } finally {
      setBusy(false);
    }
  }

  async function enter(e: React.FormEvent) {
    e.preventDefault();
    await enterWithPin();
  }

  async function enterWithCard(payload: string) {
    if (cardAndPin && pin.length < 4) {
      setPendingCard(payload);
      showApiError({ error: t("pinRequiredAfterCard") });
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/auth/card", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          card: payload,
          ...(cardAndPin ? { pin } : {}),
        }),
      });
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) {
        showApiError(body, pinError(body, res.status));
        return;
      }
      window.location.href = "/floor";
    } finally {
      setBusy(false);
    }
  }

  useAccessCardWedge({
    enabled: phase === "signin",
    mode: "always",
    onCard: (payload) => {
      if (cardAndPin) {
        setPendingCard(payload);
        setPin("");
        return;
      }
      void enterWithCard(payload);
    },
  });

  return (
    <AuthPublicShell
      locale={locale}
      title={
        phase === "outlets" ? tOut("title") : phase === "signin" ? t("title") : tAuth("loginTitle")
      }
      localeLabels={{
        groupAria: tAuth("localeToggleAria"),
        az: tAuth("localeAz"),
        ru: tAuth("localeRu"),
        en: tAuth("localeEn"),
      }}
      footer={
        <>
          <p className="mt-6 text-center text-sm">
            <a href="/login" className={LINK_ACCENT_CLASS}>
              {t("backToLogin")}
            </a>
          </p>
          <PublicLegalFooter
            locale={locale}
            faqHref={links?.helpUrl || "/help"}
            showFaq={false}
            labels={{
              navAria: tAuth("footerLegalNavAria"),
              faq: tAuth("footerFaq"),
              terms: tAuth("footerTerms"),
              privacy: tAuth("footerPrivacy"),
              status: tAuth("footerStatus"),
            }}
          />
        </>
      }
    >
      {phase === "loading" ? null : null}
      {phase === "pair" ? (
        <form onSubmit={(e) => void pair(e)} className={AUTH_FORM_STACK_CLASS}>
          <p className="text-sm text-[#7F8C8D]">{t("pairHint")}</p>
          <label className={AUTH_FIELD_GROUP_CLASS}>
            <span className={AUTH_FIELD_LABEL_CLASS}>{tLogin("login")}</span>
            <input
              className={FORM_INPUT_CLASS}
              value={loginId}
              onChange={(e) => setLoginId(e.target.value)}
              autoComplete="username"
              required
            />
          </label>
          <label className={AUTH_FIELD_GROUP_CLASS}>
            <span className={AUTH_FIELD_LABEL_CLASS}>{tLogin("password")}</span>
            <input
              className={FORM_INPUT_CLASS}
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
            />
          </label>
          <StaffLoginOrgNoField
            orgNo={orgNo}
            onOrgNoChange={setOrgNo}
            hostBound={hostBound}
            label={tAuth("organizationIdLabel")}
            placeholder={tAuth("organizationIdPlaceholder")}
          />
          <button type="submit" disabled={busy} className={`${MODAL_FOOTER_PRIMARY_CLASS} mt-1 w-full`}>
            {busy ? t("submitBusy") : t("pairSubmit")}
          </button>
        </form>
      ) : null}
      {phase === "outlets" ? (
        <OutletTileGrid
          className={outlets.length <= 3 ? "grid-cols-1 gap-3 min-[30rem]:grid-cols-3" : undefined}
          outlets={outlets}
          busy={busy}
          onPick={(o) => {
            setOutletId(o.id);
            setBusy(true);
            void bindTerminal(o.id).finally(() => setBusy(false));
          }}
        />
      ) : null}
      {phase === "signin" ? (
        <form
          onSubmit={(e) => void enter(e)}
          className={`${AUTH_FORM_STACK_CLASS} max-h-[min(34rem,calc(100vh-10rem))] gap-3`}
        >
          {cardAndPin ? (
            <p className="text-sm text-[#2980B9]" data-testid="card-ready">
              {pendingCard ? t("cardCaptured") : t("cardReadyAndPin")}
            </p>
          ) : (
            <p className="text-sm text-[#7F8C8D]">{t("cardReady")}</p>
          )}
          <div className={`grid shrink-0 gap-2 ${cardAndPin ? "" : "sm:grid-cols-2"}`}>
            {!cardAndPin ? (
              <label className={AUTH_FIELD_GROUP_CLASS}>
                <span className={AUTH_FIELD_LABEL_CLASS}>{tLogin("login")}</span>
                <input
                  className={FORM_INPUT_CLASS}
                  value={staffLogin}
                  onChange={(e) => setStaffLogin(e.target.value)}
                  autoComplete="username"
                  maxLength={80}
                  required
                />
              </label>
            ) : null}
            <label className={AUTH_FIELD_GROUP_CLASS}>
              <span className={AUTH_FIELD_LABEL_CLASS}>{t("pin")}</span>
              <input
                className={`${FORM_INPUT_CLASS} tracking-[0.3em]`}
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 8))}
                inputMode="numeric"
                autoComplete="off"
                data-pin-field="true"
              />
            </label>
          </div>
          <PinPad value={pin} onChange={setPin} disabled={busy} compact />
          <button
            type="submit"
            disabled={
              busy ||
              pin.length < 4 ||
              (cardAndPin ? pendingCard.length < 4 : staffLogin.trim().length < 1)
            }
            className={`${MODAL_FOOTER_PRIMARY_CLASS} mt-0 w-full shrink-0`}
          >
            {busy ? t("submitBusy") : t("submit")}
          </button>
        </form>
      ) : null}
    </AuthPublicShell>
  );
}

export default function PinPage() {
  const t = useTranslations("common");
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#EBEDF0] p-8 text-[#7F8C8D]">
          {t("loading")}
        </div>
      }
    >
      <PinForm />
    </Suspense>
  );
}