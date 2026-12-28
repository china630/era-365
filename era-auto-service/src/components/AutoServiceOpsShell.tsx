"use client";

import { useEffect, useState } from "react";
import { useTranslations, useLocale } from "next-intl";
import type { Locale } from "@era/i18n-common";
import { bakuTimeLabel } from "@era/satellite-kit/time";
import { LayoutDashboard, Wrench, Calendar, Settings, ShieldCheck } from "lucide-react";
import {
  EraAppRouteShell,
  HeaderOrganization,
  HeaderProfileMenu,
  SatelliteHeaderLocale,
  SatelliteNotificationBell,
  useOpsNavProfile,
  visibleOpsNavItems,
  type EraOpsNavItem,
  type HeaderProfileMenuItem,
} from "@era/satellite-kit/ui";
import { PERMISSIONS as P } from "@/lib/auth/permissions";

/** Operational clock. Slot name is the shell contract (`status`), left of plan. */
function AutoServiceHeaderStatus() {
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
function AutoServiceHeaderPlan({ edition }: { edition: string | null }) {
  const t = useTranslations("header");
  const label = edition?.trim() || t("planTier");
  return (
    <div data-era-slot="plan" className="hidden h-9 shrink-0 items-center sm:flex" title={t("planTier")}>
      <span className="inline-flex items-center rounded-md border border-[#2980B9]/15 bg-[#EBEDF0] px-2 py-1 text-[0.6875rem] font-semibold uppercase tracking-wide text-[#34495E]">
        {label}
      </span>
    </div>
  );
}

export default function AutoServiceOpsShell({ children }: { children: React.ReactNode }) {
  const t = useTranslations("nav");
  const tMeta = useTranslations("meta");
  const tHeader = useTranslations("header");
  const locale = useLocale() as Locale;
  const { profile, status } = useOpsNavProfile();
  const settings = [P.SCREEN_ADMIN_SETTINGS, P.ADMIN_SETTINGS];

  const navItems: EraOpsNavItem[] = visibleOpsNavItems(
    [
      { href: "/", label: t("home"), icon: LayoutDashboard, permission: P.SCREEN_HOME },
      { href: "/work-orders", label: t("workOrders"), icon: Wrench, permission: P.SCREEN_WORK_ORDERS },
      { href: "/appointments", label: t("appointments"), icon: Calendar, permission: P.SCREEN_APPOINTMENTS },
      { href: "/admin/settings", label: t("settings"), icon: Settings, anyPermission: settings },
      { href: "/admin/links", label: t("links"), icon: Settings, anyPermission: settings },
      {
        href: "/admin/access",
        label: t("access"),
        icon: ShieldCheck,
        anyPermission: [P.SCREEN_ADMIN_ACCESS, P.ACCESS_MANAGE],
      },
    ],
    status,
    profile,
  );

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.href = "/login";
  }

  const profileItems: HeaderProfileMenuItem[] = settings.some((p) => profile?.permissions.includes(p))
    ? [{ label: t("settings"), href: "/admin/settings" }]
    : [];

  return (
    <EraAppRouteShell
      brandTitle={tMeta("title")}
      navItems={navItems}
      profile={
        <HeaderProfileMenu
          displayName={profile?.displayName ?? ""}
          email={profile?.email ?? undefined}
          items={profileItems}
          onLogout={() => void logout()}
          logoutLabel={t("logout")}
        />
      }
      tierBar={
        <>
          <AutoServiceHeaderStatus />
          <AutoServiceHeaderPlan edition={profile?.edition ?? null} />
        </>
      }
      locale={<SatelliteHeaderLocale locale={locale} />}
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
        <HeaderOrganization variant="label" organizationName={profile?.organizationName} />
      }
    >
      {children}
    </EraAppRouteShell>
  );
}
