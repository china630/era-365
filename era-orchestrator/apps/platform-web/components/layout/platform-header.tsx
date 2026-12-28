"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { bakuTimeLabel } from "@era/satellite-kit/time";
import {
  EraAppHeader,
  HeaderOrganization,
  HeaderProfileMenu,
  SatelliteNotificationBell,
  SupportChatWidget,
  type SupportChatWidgetProps,
} from "@era/satellite-kit/ui";
import { OrchLanguageSwitcher } from "../locale/orch-language-switcher";
import type { OrchUser } from "@/lib/auth-context";

type MeBody = {
  edition?: unknown;
  organizationName?: unknown;
  data?: { edition?: unknown; organizationName?: unknown };
};

/** Operational clock. Slot name is the shell contract (`status`), left of plan. */
function PlatformHeaderStatus() {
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
      className="hidden h-9 shrink-0 items-center px-1 text-[0.8125rem] font-medium tabular-nums text-[#34495E] sm:flex"
    >
      {label}
    </time>
  );
}

/** Tier slot. Edition comes from `/api/auth/me`, never a hardcoded company. */
function PlatformHeaderPlan({ edition }: { edition: string | null }) {
  const t = useTranslations("header");
  const label = edition?.trim() || t("planTier");
  return (
    <div
      data-era-slot="plan"
      className="hidden h-9 shrink-0 items-center sm:flex"
      title={t("planTier")}
    >
      <span className="inline-flex items-center rounded-md border border-[#2980B9]/15 bg-[#EBEDF0] px-2 py-1 text-[0.6875rem] font-semibold uppercase tracking-wide text-[#34495E]">
        {label}
      </span>
    </div>
  );
}

function textField(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

export function PlatformHeader({
  onToggleMobileNav,
  mobileNavOpen,
  sidebarCollapsed,
  ready,
  token,
  user,
  onLogout,
  supportChat,
}: {
  onToggleMobileNav: () => void;
  mobileNavOpen: boolean;
  sidebarCollapsed?: boolean;
  ready: boolean;
  token: string | null;
  user: OrchUser | null;
  onLogout: () => void | Promise<void>;
  supportChat?: SupportChatWidgetProps;
}) {
  const t = useTranslations("nav");
  const tHeader = useTranslations("header");
  const displayName = user?.email?.trim() ?? "";
  const [edition, setEdition] = useState<string | null>(null);
  const [organizationName, setOrganizationName] = useState<string | null>(null);

  useEffect(() => {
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

  return (
    <EraAppHeader
      sidebarCollapsed={sidebarCollapsed}
      mobileNavOpen={mobileNavOpen}
      onToggleMobileNav={onToggleMobileNav}
      tierBar={
        <>
          <PlatformHeaderStatus />
          <PlatformHeaderPlan edition={edition} />
        </>
      }
      locale={<OrchLanguageSwitcher />}
      support={supportChat ? <SupportChatWidget {...supportChat} /> : null}
      notifications={
        <SatelliteNotificationBell
          labels={{
            // Contract: the bell accessible name is the Azerbaijani string in every locale.
            bellAria: tHeader("bellAria"),
            title: tHeader("bellTitle"),
            empty: tHeader("bellEmpty"),
            markAll: tHeader("bellMarkAll"),
            close: tHeader("bellClose"),
          }}
        />
      }
      organization={
        <div data-era-slot="organization" className="min-w-0 shrink-0">
          <HeaderOrganization
            variant="label"
            organizationName={organizationName ?? tHeader("orgFallback")}
          />
        </div>
      }
      profile={
        ready && token && user ? (
          <HeaderProfileMenu
            displayName={displayName}
            email={user.email}
            items={[]}
            onLogout={() => void onLogout()}
            logoutLabel={t("logout")}
            menuAriaLabel={t("profileMenuAria")}
          />
        ) : null
      }
    />
  );
}
