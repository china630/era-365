"use client";

import { useEffect, useState } from "react";
import { useTranslations, useLocale } from "next-intl";
import type { Locale } from "@era/i18n-common";
import { bakuTimeLabel } from "@era/satellite-kit/time";
import { LayoutDashboard, HardHat, ClipboardList, Settings, ShieldCheck } from "lucide-react";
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
function ConstructionHeaderStatus() {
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

/** Tier slot. Edition comes from `/api/auth/me`, never a hardcoded org. */
function ConstructionHeaderPlan({ edition }: { edition: string | null }) {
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

export default function ConstructionOpsShell({ children }: { children: React.ReactNode }) {
  const t = useTranslations("nav");
  const tMeta = useTranslations("meta");
  const tHeader = useTranslations("header");
  const locale = useLocale() as Locale;
  const { profile, status } = useOpsNavProfile();

  const navItems: EraOpsNavItem[] = visibleOpsNavItems(
    [
      { href: "/", label: t("home"), icon: LayoutDashboard, permission: P.SCREEN_HOME },
      { href: "/projects", label: t("projects"), icon: HardHat, permission: P.SCREEN_PROJECTS },
      { href: "/field-ops", label: t("fieldOps"), icon: HardHat, permission: P.SCREEN_FIELD_OPS },
      {
        href: "/material-requisitions",
        label: t("materialRequisitions"),
        icon: ClipboardList,
        permission: P.SCREEN_MATERIAL_REQUISITIONS,
      },
      { href: "/admin/settings", label: t("settings"), icon: Settings, permission: P.SCREEN_ADMIN_SETTINGS },
      {
        href: "/admin/rate-bases",
        label: t("rateBases"),
        icon: Settings,
        anyPermission: [P.SCREEN_ADMIN_SETTINGS, P.ESTIMATE],
      },
      { href: "/admin/links", label: t("links"), icon: Settings, permission: P.SCREEN_ADMIN_SETTINGS },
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

  const profileItems: HeaderProfileMenuItem[] = profile?.permissions.includes(P.SCREEN_ADMIN_SETTINGS)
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
          <ConstructionHeaderStatus />
          <ConstructionHeaderPlan edition={profile?.edition ?? null} />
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
