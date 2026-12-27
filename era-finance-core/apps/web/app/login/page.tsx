"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslation } from "react-i18next";
import { uiLang, type Locale } from "@era/i18n-common";
import type { OrchestratorMembershipDto } from "@era/contracts";
import {
  StaffLoginForm,
  type StaffLoginFormLabels,
  type StaffLoginSubmitInput,
  showApiError,
} from "@era/satellite-kit/ui";
import { emitClientApiError } from "../../lib/api-client";
import type { AuthUser, OrgSummary, SessionAccessFlags } from "../../lib/auth-context";
import { useAuth } from "../../lib/auth-context";
import { LanguageSwitcher } from "../language-switcher";

const LOGIN_RECENT_EMAILS_KEY = "erafinance_login_recent_emails";
const MAX_RECENT_EMAILS = 10;

const STAFF_PICK_LABELS: Record<
  Locale,
  Pick<
    StaffLoginFormLabels,
    | "pickOrganizationTitle"
    | "pickOrganizationHint"
    | "organization"
    | "continue"
    | "forgotPassword"
  >
> = {
  az: {
    pickOrganizationTitle: "Şirkəti seçin",
    pickOrganizationHint:
      "Hesabınız bir neçə şirkətə bağlıdır. Daxil olmaq üçün birini seçin.",
    organization: "Şirkət",
    continue: "Davam et",
    forgotPassword: "Şifrəni unutmusunuz?",
  },
  ru: {
    pickOrganizationTitle: "Выберите компанию",
    pickOrganizationHint:
      "Ваш аккаунт привязан к нескольким компаниям. Выберите, куда войти.",
    organization: "Компания",
    continue: "Продолжить",
    forgotPassword: "Забыли пароль?",
  },
  en: {
    pickOrganizationTitle: "Choose company",
    pickOrganizationHint:
      "Your account belongs to more than one company. Select where to sign in.",
    organization: "Company",
    continue: "Continue",
    forgotPassword: "Forgot password?",
  },
};

function loadRecentLoginEmails(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(LOGIN_RECENT_EMAILS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((x): x is string => typeof x === "string" && x.trim().includes("@"));
  } catch {
    return [];
  }
}

function rememberLoginEmail(email: string) {
  const trimmed = email.trim();
  if (!trimmed || !trimmed.includes("@")) return;
  const lower = trimmed.toLowerCase();
  const existing = loadRecentLoginEmails();
  const without = existing.filter((e) => e.trim().toLowerCase() !== lower);
  const next = [trimmed, ...without].slice(0, MAX_RECENT_EMAILS);
  try {
    localStorage.setItem(LOGIN_RECENT_EMAILS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
}

function orgsToMemberships(orgs: OrgSummary[]): OrchestratorMembershipDto[] {
  return orgs.map((o) => ({
    organizationId: o.id,
    organizationName: o.name,
    role: o.role,
    isOwner: o.role === "OWNER",
  }));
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
  const [recentEmails, setRecentEmails] = useState<string[]>([]);
  const [pageError, setPageError] = useState<string | undefined>();

  const pickCopy = STAFF_PICK_LABELS[locale];
  const labels: StaffLoginFormLabels = {
    loginTitle: t("auth.loginTitle"),
    loginId: t("auth.loginId", { defaultValue: t("auth.email") }),
    password: t("auth.password"),
    submitLogin: t("auth.submitLogin"),
    submitBusy: t("auth.submitBusy"),
    loginFailed: t("auth.loginFailed"),
    ...pickCopy,
  };

  useEffect(() => {
    if (searchParams.get("reason") === "expired") {
      setPageError(t("auth.loginFailed"));
    }
    if (searchParams.get("reason") === "handoff") {
      setPageError(t("auth.loginTitle"));
    }
  }, [searchParams, t]);

  useEffect(() => {
    setRecentEmails(loadRecentLoginEmails());
  }, []);

  useEffect(() => {
    if (!ready || !token || !user) return;
    router.replace("/home");
  }, [ready, token, user, router]);

  if (ready && token && user) return null;

  return (
    <StaffLoginForm
      locale={locale}
      labels={labels}
      error={pageError}
      localeControl={<LanguageSwitcher />}
      formExtras={
        <datalist id="erafinance-login-recent-emails">
          {recentEmails.map((e) => (
            <option key={e} value={e} />
          ))}
        </datalist>
      }
      onSubmitCredentials={async ({
        identifier,
        password,
        organizationId,
      }: StaffLoginSubmitInput) => {
        try {
          const res = await fetch("/api/auth/login", {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ identifier, password, organizationId }),
          });
          if (!res.ok) {
            const text = await res.text().catch(() => null);
            showApiError(text, t("auth.loginFailed"));
            return { ok: false as const, error: t("auth.loginFailed") };
          }
          const data = (await res.json()) as {
            user?: Record<string, unknown>;
            organizations?: OrgSummary[];
          };
          const orgs = data.organizations ?? [];
          return {
            ok: true as const,
            memberships: orgsToMemberships(orgs),
            defaultOrganizationId:
              typeof data.user?.organizationId === "string"
                ? data.user.organizationId
                : orgs[0]?.id ?? null,
          };
        } catch {
          emitClientApiError(503, t("auth.apiUnreachable", { url: "" }));
          return { ok: false as const, error: t("auth.loginFailed") };
        }
      }}
      onCompleteLogin={async ({
        identifier,
        password,
        organizationId,
      }: StaffLoginSubmitInput) => {
        const res = await fetch("/api/auth/login", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ identifier, password, organizationId }),
        });
        if (!res.ok) {
          throw new Error(t("auth.loginFailed"));
        }
        const data = (await res.json()) as {
          user?: Record<string, unknown>;
          organizations?: OrgSummary[];
          access?: SessionAccessFlags;
        };
        if (!data.user) {
          throw new Error(t("auth.loginFailed"));
        }
        rememberLoginEmail(identifier);
        login(
          normalizeLoginUser(data.user),
          data.organizations ?? [],
          data.access,
        );
        window.location.assign("/home");
      }}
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