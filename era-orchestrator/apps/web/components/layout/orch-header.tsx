"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { bakuTimeLabel } from "@era/satellite-kit/time";
import {
  EraAppHeader,
  HeaderProfileMenu,
  SupportChatWidget,
  resolveSupportApiBase,
  type HeaderProfileMenuItem,
} from "@era/satellite-kit/ui";
import { OrchLanguageSwitcher } from "../locale/orch-language-switcher";
import { OrchNotificationBell } from "../notifications/orch-notification-bell";
import { HeaderOrganizationSwitcher } from "../header-organization-switcher";
import { OrchestratorHeaderTierBar } from "../orchestrator-header-tier-bar";
import type { OrchUser } from "../../lib/auth-context";

type MeBody = {
  edition?: unknown;
  organizationName?: unknown;
  data?: { edition?: unknown; organizationName?: unknown };
};

function textField(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

/** Operational clock. Slot name is the shell contract (`status`), left of plan. */
function OrchHeaderStatus() {
  const t = useTranslations("header");
  const [label, setLabel] = useState("");

  useEffect(() => {
    const tick = () => setLabel(bakuTimeLabel(new Date()));
    tick();
    const id = window.setInterval(tick, 30_000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <time
      data-era-slot="status"
      dateTime={label || undefined}
      aria-label={t("statusClock")}
      className="hidden h-9 shrink-0 items-center px-1 text-[13px] font-medium tabular-nums text-[#34495E] sm:flex"
    >
      {label}
    </time>
  );
}

/** Tier slot. Edition comes from `/api/auth/me`, never a hardcoded company. */
function OrchHeaderPlan({ edition }: { edition: string | null }) {
  const t = useTranslations("header");
  const label = edition?.trim() || t("planTier");
  return (
    <span className="inline-flex h-9 shrink-0 items-center rounded-md border border-[#2980B9]/15 bg-[#EBEDF0] px-2 py-1 text-[11px] font-semibold uppercase tracking-wide text-[#34495E]">
      <span className="sr-only">{t("planTier")}: </span>
      {label}
    </span>
  );
}

/** Finance `MainHeader` — same EraAppHeader slots and conditional props. */
export function OrchHeader({
  onToggleMobileNav,
  mobileNavOpen,
  sidebarCollapsed,
  ready,
  token,
  user,
  onLogout,
}: {
  onToggleMobileNav: () => void;
  mobileNavOpen: boolean;
  sidebarCollapsed?: boolean;
  ready: boolean;
  token: string | null;
  user: OrchUser | null;
  onLogout: () => void | Promise<void>;
}) {
  const t = useTranslations("nav");
  const tAuth = useTranslations("auth");
  const tLogin = useTranslations("login");
  const tHeader = useTranslations("header");

  const profileItems: HeaderProfileMenuItem[] = [
    { label: t("settings"), href: "/settings" },
    { label: t("organizations"), href: "/organizations" },
  ];

  const displayName = user?.email?.trim() ?? "";
  const signedIn = Boolean(ready && token && user);
  const [edition, setEdition] = useState<string | null>(null);
  const [organizationName, setOrganizationName] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    async function load() {
      try {
        const headers = new Headers();
        if (token) headers.set("Authorization", `Bearer ${token}`);
        const res = await fetch("/api/auth/me", { cache: "no-store", headers });
        if (!res.ok) return;
        const body = (await res.json()) as MeBody;
        const row = body.data && typeof body.data === "object" ? body.data : body;
        if (cancelled) return;
        setEdition(textField(row.edition));
        setOrganizationName(textField(row.organizationName));
      } catch {
        /* plan slot keeps the translated fallback */
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [token]);

  const guestActions =
    ready && !token ? (
      <div className="flex gap-2 sm:gap-3">
        <Link
          href="/login"
          className="rounded-lg border border-[#D5DADF] bg-white px-2.5 py-2 text-[13px] font-medium text-[#34495E] transition hover:border-[#34495E] hover:bg-[#34495E]/5 sm:px-3"
        >
          {tAuth("loginTitle")}
        </Link>
        <Link
          href="/register"
          className="rounded-lg border border-[#D5DADF] bg-white px-2.5 py-2 text-[13px] font-medium text-[#34495E] transition hover:border-[#34495E]/5 sm:px-3"
        >
          {tLogin("createAccount")}
        </Link>
      </div>
    ) : null;

  return (
    <EraAppHeader
      sidebarCollapsed={sidebarCollapsed}
      mobileNavOpen={mobileNavOpen}
      onToggleMobileNav={onToggleMobileNav}
      tierBar={
        signedIn ? (
          <>
            <OrchHeaderStatus />
            <div
              data-era-slot="plan"
              className="hidden min-w-0 items-center gap-2 sm:flex"
            >
              <OrchHeaderPlan edition={edition} />
              <OrchestratorHeaderTierBar />
            </div>
          </>
        ) : undefined
      }
      locale={ready && token ? <OrchLanguageSwitcher /> : undefined}
      support={
        signedIn ? (
          <SupportChatWidget
            apiBase={resolveSupportApiBase()}
            accessToken={token}
            satellite="orchestrator-web"
          />
        ) : undefined
      }
      notifications={
        signedIn ? (
          <div className="shrink-0">
            <OrchNotificationBell />
          </div>
        ) : undefined
      }
      organization={
        signedIn ? (
          <div data-era-slot="organization" className="hidden min-w-0 shrink-0 sm:block">
            <HeaderOrganizationSwitcher
              fallbackName={organizationName ?? tHeader("orgFallback")}
            />
          </div>
        ) : undefined
      }
      profile={
        signedIn && user ? (
          <HeaderProfileMenu
            displayName={displayName}
            email={user.email}
            items={profileItems}
            onLogout={() => void onLogout()}
            logoutLabel={t("logout")}
            menuAriaLabel={t("profileMenuAria")}
          />
        ) : (
          guestActions
        )
      }
    />
  );
}
