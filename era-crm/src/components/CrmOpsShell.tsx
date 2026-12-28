"use client";

import { useEffect, useState } from "react";
import { useTranslations, useLocale } from "next-intl";
import type { Locale } from "@era/i18n-common";
import { bakuTimeLabel } from "@era/satellite-kit/time";
import {
  LayoutDashboard,
  Users,
  MapPin,
  Inbox,
  Settings,
  Upload,
  ShieldCheck,
  Plug,
  BarChart3,
  ListFilter,
  Building2,
} from "lucide-react";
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
import IncomingCallToast from "@/components/IncomingCallToast";

/** Operational clock. Slot name is the shell contract (`status`), left of plan. */
function CrmHeaderStatus() {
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

/** Tier slot. Edition from `/api/auth/me` until a billing snapshot is wired. */
function CrmHeaderPlan({ edition }: { edition: string | null }) {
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

export default function CrmOpsShell({ children }: { children: React.ReactNode }) {
  const t = useTranslations("nav");
  const tMeta = useTranslations("meta");
  const tNotify = useTranslations("notifications");
  const locale = useLocale() as Locale;
  const { profile, status } = useOpsNavProfile();

  const navItems: EraOpsNavItem[] = visibleOpsNavItems(
    [
      { href: "/", label: t("home"), icon: LayoutDashboard, permission: P.SCREEN_HOME },
      { href: "/leads", label: t("leads"), icon: Users, permission: P.SCREEN_LEADS },
      { href: "/unsorted", label: t("unsorted"), icon: ListFilter, permission: P.SCREEN_LEADS },
      { href: "/parties", label: t("parties"), icon: Building2, permission: P.SCREEN_LEADS },
      { href: "/visits", label: t("visits"), icon: MapPin, permission: P.SCREEN_VISITS },
      { href: "/inbox", label: t("inbox"), icon: Inbox, permission: P.SCREEN_INBOX },
      { href: "/reports", label: t("reports"), icon: BarChart3, permission: P.SCREEN_REPORTS },
      { href: "/admin/import", label: t("import"), icon: Upload, permission: P.ADMIN_IMPORT },
      { href: "/admin/settings", label: t("settings"), icon: Settings, permission: P.ADMIN_PIPELINE },
      {
        href: "/admin/pipelines",
        label: t("pipelines"),
        icon: ListFilter,
        permission: P.ADMIN_PIPELINE,
      },
      {
        href: "/admin/custom-fields",
        label: t("customFields"),
        icon: Settings,
        permission: P.ADMIN_PIPELINE,
      },
      { href: "/admin/links", label: t("links"), icon: Settings, permission: P.ADMIN_PIPELINE },
      {
        href: "/admin/integrations",
        label: t("integrations"),
        icon: Plug,
        anyPermission: [P.SCREEN_ADMIN_INTEGRATIONS, P.ADMIN_INTEGRATIONS],
      },
      {
        href: "/admin/users",
        label: t("users"),
        icon: Users,
        anyPermission: [P.SCREEN_ADMIN_USERS, P.ACCESS_MANAGE],
      },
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

  const profileItems: HeaderProfileMenuItem[] = profile?.permissions.includes(P.ADMIN_PIPELINE)
    ? [{ label: t("settings"), href: "/admin/settings" }]
    : [];

  return (
    <EraAppRouteShell
      brandTitle={tMeta("title")}
      navItems={navItems}
      tierBar={
        <>
          <CrmHeaderStatus />
          <CrmHeaderPlan edition={profile?.edition ?? null} />
        </>
      }
      locale={<SatelliteHeaderLocale locale={locale} />}
      notifications={
        <SatelliteNotificationBell
          labels={{
            // Contract: the bell accessible name is the Azerbaijani string in every locale.
            bellAria: tNotify("bellAria"),
            title: tNotify("title"),
            empty: tNotify("empty"),
            markAll: tNotify("markAll"),
            close: tNotify("close"),
          }}
        />
      }
      organization={
        <HeaderOrganization variant="label" organizationName={profile?.organizationName} />
      }
      profile={
        <HeaderProfileMenu
          displayName={profile?.displayName ?? ""}
          email={profile?.email ?? undefined}
          items={profileItems}
          onLogout={() => void logout()}
          logoutLabel={t("logout")}
        />
      }
    >
      {children}
      {status === "ready" && profile ? <IncomingCallToast /> : null}
    </EraAppRouteShell>
  );
}
