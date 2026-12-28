"use client";

import { useEffect, useState } from "react";
import { useTranslations, useLocale } from "next-intl";
import { usePathname } from "next/navigation";
import type { Locale } from "@era/i18n-common";
import { bakuTimeLabel } from "@era/satellite-kit/time";
import {
  LayoutDashboard,
  Settings,
  ShoppingCart,
  Package,
  BarChart3,
  Upload,
  ShieldCheck,
  Users,
  ClipboardList,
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

/** Operational clock. Slot name is the shell contract (`status`), left of plan. */
function RetailHeaderStatus() {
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

/** Tier slot. Edition comes from `/api/auth/me`, never a hardcoded store. */
function RetailHeaderPlan({ edition }: { edition: string | null }) {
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

export default function RetailOpsShell({ children }: { children: React.ReactNode }) {
  const t = useTranslations("nav");
  const tMeta = useTranslations("meta");
  const tHeader = useTranslations("header");
  const pathname = usePathname();
  const locale = useLocale() as Locale;
  const { profile, status } = useOpsNavProfile();
  const executive = profile?.isOwner === true || profile?.isPlatformSuperAdmin === true;

  const navItems: EraOpsNavItem[] = visibleOpsNavItems(
    [
      { href: "/", label: t("home"), icon: LayoutDashboard, permission: P.SCREEN_HOME },
      { href: "/pos", label: t("pos"), icon: ShoppingCart, permission: P.SCREEN_POS },
      { href: "/stock-check", label: t("stockCheck"), icon: Package, permission: P.SCREEN_STOCK_CHECK },
      { href: "/admin/replenishment", label: t("replenishment"), icon: Package, permission: P.ADMIN_IMPORT },
      { href: "/admin/catalog", label: t("catalog"), icon: ClipboardList, permission: P.HOTEL_REVENUE_CODES },
      { href: "/admin/links", label: t("links"), icon: ClipboardList, permission: P.ADMIN_SETTINGS },
      { href: "/admin/import", label: t("import"), icon: Upload, permission: P.ADMIN_IMPORT },
      { href: "/settings", label: t("settings"), icon: Settings, permission: P.SCREEN_SETTINGS },
      {
        id: "accounts",
        label: t("accounts"),
        icon: Users,
        anyPermission: [P.SCREEN_ADMIN_ACCESS, P.ACCESS_MANAGE],
        children: [
          {
            id: "accounts-users",
            href: "/settings/users",
            label: t("users"),
            icon: Users,
            active: pathname.startsWith("/settings/users"),
            anyPermission: [P.SCREEN_ADMIN_ACCESS, P.ACCESS_MANAGE],
          },
          {
            id: "accounts-access",
            href: "/admin/access",
            label: t("access"),
            icon: ShieldCheck,
            active: pathname.startsWith("/admin/access"),
            anyPermission: [P.SCREEN_ADMIN_ACCESS, P.ACCESS_MANAGE],
          },
          {
            id: "accounts-logins",
            href: "/settings/logins",
            label: t("logins"),
            icon: ClipboardList,
            active: pathname.startsWith("/settings/logins"),
            anyPermission: [P.SCREEN_ADMIN_ACCESS, P.ACCESS_MANAGE],
          },
        ],
      },
      { href: "/executive", label: t("executive"), icon: BarChart3, when: executive },
    ],
    status,
    profile,
  );

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.href = "/login";
  }

  const profileItems: HeaderProfileMenuItem[] = [{ label: t("settings"), href: "/settings" }];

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
          logoutLabel={t("logout", { defaultValue: "Logout" })}
        />
      }
      organization={
        <HeaderOrganization variant="label" organizationName={profile?.organizationName} />
      }
      tierBar={
        <>
          <RetailHeaderStatus />
          <RetailHeaderPlan edition={profile?.edition ?? null} />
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
    >
      {children}
    </EraAppRouteShell>
  );
}
