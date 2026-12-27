"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslation } from "react-i18next";
import { uiLang, type Locale } from "@era/i18n-common";
import {
  AuthLoginCard,
  buildAuthLoginLabels,
  showApiError,
  persistLoginOrgNo,
  useStaffLoginOrgNo,
  StaffLoginOrgNoField,
} from "@era/satellite-kit/ui";
import type { AuthUser, OrgSummary, SessionAccessFlags } from "../../lib/auth-context";
import { useAuth } from "../../lib/auth-context";
import { LanguageSwitcher } from "../language-switcher";

const LOGIN_RECENT_EMAILS_KEY = "erafinance_login_recent_emails";
const MAX_RECENT_LOGINS = 10;

function loadRecentLoginIds(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(LOGIN_RECENT_EMAILS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((x): x is string => typeof x === "string" && x.trim().length > 0);
  } catch {
    return [];
  }
}

function rememberLoginId(loginId: string) {
  const trimmed = loginId.trim();
  if (!trimmed) return;
  const lower = trimmed.toLowerCase();
  const existing = loadRecentLoginIds();
  const without = existing.filter((e) => e.trim().toLowerCase() !== lower);
  const next = [trimmed, ...without].slice(0, MAX_RECENT_LOGINS);
  try {
    localStorage.setItem(LOGIN_RECENT_EMAILS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
}

function normalizeLoginUser(raw: Record<string, unknown>): AuthUser {
  return {
    id: String(raw.id ?? raw.userId ?? ""),
    email: String(raw.email ?? ""),
    role: typeof raw.role === "string" ? raw.role : null,
    organizationId:
      typeof raw.organizationId === "string" ? raw.organizationId : null,
    firstName: typeof raw.firstName === "string" ? raw.firstName : null,
    lastName: typeof raw.lastName === "string" ? raw.lastName : null,
    fullName: typeof raw.fullName === "string" ? raw.fullName : null,
    avatarUrl: typeof raw.avatarUrl === "string" ? raw.avatarUrl : null,
    phone: typeof raw.phone === "string" ? raw.phone : null,
    locale: raw.locale === "AZ" || raw.locale === "RU" ? raw.locale : undefined,
    isSuperAdmin: raw.isSuperAdmin === true,
    isOwner: raw.isOwner === true,
  };
}

function LoginFormInner() {
  const { t, i18n } = useTranslation();
  const locale = uiLang(i18n.language);
  const searchParams = useSearchParams();
  const { login, token, ready, user } = useAuth();
  const router = useRouter();
  const [loginId, setLoginId] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [pageError, setPageError] = useState<string | undefined>();
  const [recentLogins, setRecentLogins] = useState<string[]>([]);
  const { orgNo, setOrgNo, hostBound } = useStaffLoginOrgNo(searchParams);

  const labels = buildAuthLoginLabels((key) => t(`auth.${key}`));

  useEffect(() => {
    if (searchParams.get("reason") === "expired") {
      setPageError(t("auth.loginFailed"));
    }
    setRecentLogins(loadRecentLoginIds());
  }, [searchParams, t]);

  useEffect(() => {
    if (!ready || !token || !user) return;
    router.replace("/home");
  }, [ready, token, user, router]);

  if (ready && token && user) return null;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setPageError(undefined);
    try {
      const org = orgNo.trim();
      if (!hostBound && !org) {
        setPageError(t("auth.orgCodeRequired", { defaultValue: t("auth.loginFailed") }));
        return;
      }
      const payload: { login: string; password: string; orgNo?: string } = {
        login: loginId.trim(),
        password,
      };
      if (org) payload.orgNo = org;
      const res = await fetch("/api/auth/login", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const text = await res.text().catch(() => null);
        showApiError(text, t("auth.loginFailed"));
        return;
      }
      if (org) persistLoginOrgNo(org);
      rememberLoginId(loginId);
      const data = (await res.json()) as {
        user?: Record<string, unknown>;
        organizations?: OrgSummary[];
        access?: SessionAccessFlags;
      };
      if (!data.user) {
        setPageError(t("auth.loginFailed"));
        return;
      }
      login(
        normalizeLoginUser(data.user),
        data.organizations ?? [],
        data.access,
      );
      window.location.assign("/home");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLoginCard
      locale={locale}
      labels={labels}
      loginId={loginId}
      password={password}
      onLoginIdChange={setLoginId}
      onPasswordChange={setPassword}
      onSubmit={onSubmit}
      busy={busy}
      error={pageError}
      localeControl={<LanguageSwitcher />}
      loginDatalistId="erafinance-login-recent"
      formExtras={
        <>
          <StaffLoginOrgNoField
            orgNo={orgNo}
            onOrgNoChange={setOrgNo}
            hostBound={hostBound}
            label={t("auth.organizationIdLabel", {
              defaultValue: t("auth.orgNo", { defaultValue: "Organization code" }),
            })}
            placeholder={t("auth.organizationIdPlaceholder", {
              defaultValue: "104221",
            })}
          />
          <datalist id="erafinance-login-recent">
            {recentLogins.map((id) => (
              <option key={id} value={id} />
            ))}
          </datalist>
        </>
      }
    />
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginFormInner />
    </Suspense>
  );
}