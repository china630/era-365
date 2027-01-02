"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useTranslations, useLocale } from "next-intl";
import type { Locale } from "@era/i18n-common";
import {
  ChefHat,
  ClipboardList,
  LayoutDashboard,
  LayoutGrid,
  LayoutTemplate,
  Receipt,
  UtensilsCrossed,
  LayoutPanelTop,
  ScrollText,
  Settings,
  Monitor,
  Upload,
  Shield,
  Soup,
  Link2,
  Users,
  Printer,
  Calculator,
  TrendingUp,
  Scale,
  BadgePercent,
} from "lucide-react";
import {
  EraAppRouteShell,
  HeaderOrganization,
  HeaderProfileMenu,
  SatelliteHeaderLocale,
  SatelliteNotificationBell,
  useOpsNavProfile,
  opsNavRowVisible,
  type EraOpsNavItem,
  type HeaderProfileMenuItem,
  type OpsNavCondition,
  type OpsNavProfile,
} from "@era/satellite-kit/ui";
import { usePosUiMode } from "@/components/PosUiModeToggle";
import OfflineReplayBridge from "@/components/OfflineReplayBridge";
import PwaRegister from "@/components/PwaRegister";
import OfflineStatusChip from "@/components/OfflineStatusChip";
import FiscalRouteBadge from "@/components/FiscalRouteBadge";
import StaffCardSwitchHost from "@/components/access-card/StaffCardSwitchHost";
import PinOutletSwitch from "@/components/PinOutletSwitch";
import { bakuTimeLabel } from "@era/satellite-kit/time";
import { PERMISSIONS, type Permission } from "@/lib/auth/permissions";
import { isFnbPreset } from "@/lib/fnb-edition";
import { sessionHasFnbPermission } from "@/lib/auth/permission-check";
import { capsFromProfile, type OutletCapFlags as CapFlags } from "@/lib/outlet-cap-flags";

const LINK_SCREENS: Record<string, Permission> = {
  "/": PERMISSIONS.SCREEN_HOME,
  "/floor": PERMISSIONS.SCREEN_FLOOR,
  "/orders": PERMISSIONS.SCREEN_ORDERS,
  "/kds": PERMISSIONS.SCREEN_KDS,
  "/garson": PERMISSIONS.SCREEN_WAITER_KITCHEN,
  "/print-queue": PERMISSIONS.SCREEN_WAITER_KITCHEN,
  "/admin/menu": PERMISSIONS.SCREEN_ADMIN_MENU,
  "/admin/tables": PERMISSIONS.SCREEN_ADMIN_TABLES,
  "/admin/buffet": PERMISSIONS.SCREEN_ADMIN_BUFFET,
  "/admin/buffet/templates": PERMISSIONS.SCREEN_ADMIN_BUFFET,
  "/admin/buffet/management": PERMISSIONS.SCREEN_ADMIN_BUFFET,
  "/admin/buffet/forecast": PERMISSIONS.SCREEN_ADMIN_BUFFET,
  "/admin/buffet/norms": PERMISSIONS.SCREEN_ADMIN_BUFFET,
  "/admin/buffet/cost-run": PERMISSIONS.SCREEN_ADMIN_BUFFET,
  "/admin/settings": PERMISSIONS.SCREEN_ADMIN_SETTINGS,
  "/admin/desktop-devices": PERMISSIONS.SCREEN_ADMIN_SETTINGS,
  "/admin/fiscal-status": PERMISSIONS.SCREEN_SALES,
  "/reports/day-close": PERMISSIONS.SCREEN_SALES,
  "/admin/import": PERMISSIONS.SCREEN_ADMIN_IMPORT,
  "/admin/cedvel": PERMISSIONS.SCREEN_ADMIN_ROSTER,
  "/admin/roster": PERMISSIONS.SCREEN_ADMIN_ROSTER,
  "/admin/access": PERMISSIONS.SCREEN_ADMIN_ACCESS,
  "/admin/audit": PERMISSIONS.SCREEN_ADMIN_AUDIT,
  "/admin/links": PERMISSIONS.SCREEN_ADMIN_LINKS,
  "/sales": PERMISSIONS.SCREEN_SALES,
  "/reports/x": PERMISSIONS.SCREEN_SALES,
  "/reports/journal": PERMISSIONS.SCREEN_SALES,
  "/admin/limits": PERMISSIONS.SCREEN_ADMIN_LIMITS,
  "/floor/hall": PERMISSIONS.SCREEN_FLOOR,
};

const HALLS = ["cafe", "restaurant"] as const;

type ShellLink = OpsNavCondition & {
  href?: string;
  key: string;
  icon: typeof LayoutDashboard;
  children?: ShellLink[];
};

/** Catalog order. Several enabled halls give the union of their screens. */
function buildShellLinks(caps: CapFlags): ShellLink[] {
  return [
    { href: "/", key: "dashboard", icon: LayoutDashboard, preset: HALLS },
    {
      key: "groupPos",
      icon: LayoutGrid,
      preset: HALLS,
      when: caps.till,
      children: [
        {
          href: "/floor",
          key: "floor",
          icon: LayoutGrid,
          preset: HALLS,
          when: caps.till,
        },
        { href: "/orders", key: "orders", icon: Receipt, preset: HALLS, when: caps.till },
        { href: "/floor/hall", key: "hall", icon: LayoutPanelTop, preset: HALLS, when: caps.till },
      ],
    },
    {
      key: "groupKitchen",
      icon: ChefHat,
      preset: HALLS,
      when: caps.till,
      children: [
        {
          href: "/kds",
          key: "kds",
          icon: ChefHat,
          preset: HALLS,
          module: "fnb_kitchen_kds",
          when: caps.till,
        },
        {
          href: "/garson",
          key: "garson",
          icon: Users,
          preset: HALLS,
          module: "fnb_kitchen_kds",
          when: caps.till,
        },
        {
          href: "/print-queue",
          key: "printQueue",
          icon: Printer,
          preset: HALLS,
          when: caps.till,
        },
      ],
    },
    {
      key: "groupSales",
      icon: ScrollText,
      preset: HALLS,
      when: caps.till,
      children: [
        { href: "/sales", key: "sales", icon: ScrollText, preset: HALLS, when: caps.till },
        { href: "/reports/journal", key: "journal", icon: ClipboardList, preset: HALLS, when: caps.till },
        { href: "/reports/x", key: "xReport", icon: BadgePercent, preset: HALLS, when: caps.till },
        {
          href: "/admin/fiscal-status",
          key: "fiscalStatus",
          icon: Receipt,
          preset: HALLS,
          when: caps.till,
        },
        {
          href: "/reports/day-close",
          key: "dayClose",
          icon: Calculator,
          preset: HALLS,
          when: caps.till,
        },
        { href: "/admin/limits", key: "limits", icon: Shield, preset: HALLS, when: caps.till },
      ],
    },
    {
      key: "groupCatalog",
      icon: UtensilsCrossed,
      preset: HALLS,
      children: [
        { href: "/admin/menu", key: "menu", icon: UtensilsCrossed, preset: HALLS },
        {
          href: "/admin/tables",
          key: "tables",
          icon: LayoutPanelTop,
          preset: HALLS,
          when: caps.tables,
        },
      ],
    },
    {
      key: "buffet",
      icon: Soup,
      preset: HALLS,
      module: "fnb_buffet_planner",
      when: caps.buffetPlanner,
      children: [
        {
          href: "/admin/buffet",
          key: "buffetPlans",
          icon: Soup,
          preset: HALLS,
          module: "fnb_buffet_planner",
          when: caps.buffetPlanner,
        },
        {
          href: "/admin/buffet/templates",
          key: "buffetTemplates",
          icon: LayoutTemplate,
          preset: HALLS,
          module: "fnb_buffet_planner",
          when: caps.buffetPlanner,
        },
        {
          href: "/admin/buffet/management",
          key: "buffetManagement",
          icon: ClipboardList,
          preset: HALLS,
          module: "fnb_buffet_planner",
          when: caps.buffetPlanner,
        },
        {
          href: "/admin/buffet/forecast",
          key: "buffetForecast",
          icon: TrendingUp,
          preset: HALLS,
          module: "fnb_buffet_planner",
          when: caps.buffetPlanner,
        },
        {
          href: "/admin/buffet/norms",
          key: "buffetNorms",
          icon: Scale,
          preset: HALLS,
          module: "fnb_buffet_planner",
          when: caps.buffetPlanner,
        },
        {
          href: "/admin/buffet/cost-run",
          key: "buffetCostRun",
          icon: Calculator,
          preset: HALLS,
          module: "fnb_buffet_planner",
          when: caps.buffetPlanner,
        },
      ],
    },
    {
      key: "groupAdmin",
      icon: Settings,
      preset: HALLS,
      children: [
        { href: "/admin/import", key: "import", icon: Upload, preset: HALLS },
        {
          href: "/admin/roster",
          key: "roster",
          icon: Users,
          preset: HALLS,
        },
        {
          href: "/admin/cedvel",
          key: "cedvel",
          icon: ClipboardList,
          preset: HALLS,
        },
        { href: "/admin/settings", key: "settings", icon: Settings, preset: HALLS },
        { href: "/admin/desktop-devices", key: "desktopDevices", icon: Monitor, preset: HALLS },
        { href: "/admin/links", key: "adminLinks", icon: Link2, preset: HALLS },
        { href: "/admin/audit", key: "audit", icon: ScrollText, preset: HALLS },
        { href: "/admin/access", key: "access", icon: Shield, preset: HALLS },
      ],
    },
  ];
}

/**
 * Hall presets filter the menu once the org has synced cafe / restaurant / banquet.
 * A profile with none of those (the shell gate's generic `/api/auth/me`, or a payload
 * before presets exist) keeps the hall union so `/` is not an empty shell.
 * Real `/api/auth/me` always clamps presets, so a configured venue is unchanged.
 */
function profileGatesHallPreset(profile: OpsNavProfile | null): boolean {
  return (profile?.presets ?? []).some((code) => isFnbPreset(code));
}

function withoutHallPreset(link: ShellLink): ShellLink {
  const next: ShellLink = { ...link };
  delete next.preset;
  if (next.children) next.children = next.children.map(withoutHallPreset);
  return next;
}

function shellLinksForProfile(caps: CapFlags, profile: OpsNavProfile | null): ShellLink[] {
  const links = buildShellLinks(caps);
  if (profileGatesHallPreset(profile)) return links;
  return links.map(withoutHallPreset);
}

/** Operational clock plus offline/fiscal chips. Slot name is the shell contract (`status`). */
function FnbHeaderStatus() {
  const t = useTranslations("header");
  const [label, setLabel] = useState("");

  useEffect(() => {
    const tick = () => setLabel(bakuTimeLabel(new Date()));
    tick();
    const id = window.setInterval(tick, 30_000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <div data-era-slot="status" className="hidden h-9 shrink-0 items-center gap-2 sm:flex">
      <time
        dateTime={label || undefined}
        aria-label={t("statusClock")}
        className="px-1 text-[0.8125rem] font-medium tabular-nums text-[#34495E]"
      >
        {label}
      </time>
      <OfflineStatusChip />
      <FiscalRouteBadge />
    </div>
  );
}

/** Tier slot. Edition comes from `/api/auth/me`, never a hardcoded venue. */
function FnbHeaderPlan({ edition }: { edition: string | null }) {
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

function allowLink(permission: string, profile: OpsNavProfile): boolean {
  return sessionHasFnbPermission(
    {
      login: profile.login,
      email: profile.email ?? undefined,
      role: profile.role,
      permissions: profile.permissions,
      isOwner: profile.isOwner,
      pin: profile.pin,
    },
    permission as Permission,
  );
}

export default function FnbOpsShell({ children }: { children: React.ReactNode }) {
  const t = useTranslations("nav");
  const tHeader = useTranslations("header");
  const locale = useLocale() as Locale;
  const pathname = usePathname();
  const { profile, status: navStatus } = useOpsNavProfile();
  const [uiMode] = usePosUiMode(
    navStatus === "ready"
      ? {
          permissions: profile?.permissions,
        }
      : null,
  );
  const elektraFloor = uiMode === "elektra" && pathname === "/floor";

  const logout = useCallback(async () => {
    let pin = profile?.pin === true;
    try {
      const res = await fetch("/api/auth/logout", { method: "POST" });
      const data = (await res.json()) as { pin?: boolean };
      if (data?.pin === true) pin = true;
    } catch {
      /* keep the flag we already have */
    }
    window.location.href = pin ? "/pin" : "/login";
  }, [profile?.pin]);

  useEffect(() => {
    if (navStatus !== "ready" || !profile) return;
    const caps = capsFromProfile(profile);
    if (pathname.startsWith("/admin/buffet") && !caps.buffetPlanner) {
      window.location.replace("/");
      return;
    }
    if (
      (pathname === "/floor" ||
        pathname.startsWith("/floor/") ||
        pathname === "/orders" ||
        pathname.startsWith("/orders/") ||
        pathname === "/sales" ||
        pathname.startsWith("/sales/") ||
        pathname.startsWith("/reports/")) &&
      !caps.till
    ) {
      window.location.replace(caps.buffetPlanner ? "/admin/buffet" : "/");
      return;
    }
    if (
      (pathname === "/admin/tables" || pathname.startsWith("/admin/tables/")) &&
      !caps.tables
    ) {
      window.location.replace("/");
    }
  }, [navStatus, profile, pathname]);

  useEffect(() => {
    if (!profile?.pin) return;
    const idleMs = 5 * 60 * 1000;
    let timer = window.setTimeout(() => {
      void logout();
    }, idleMs);
    const bump = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        void logout();
      }, idleMs);
    };
    window.addEventListener("pointerdown", bump);
    window.addEventListener("keydown", bump);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pointerdown", bump);
      window.removeEventListener("keydown", bump);
    };
  }, [profile?.pin, logout]);

  const bare =
    pathname === "/login" ||
    pathname === "/pin" ||
    pathname === "/select-outlet" ||
    pathname.startsWith("/m/") ||
    pathname.startsWith("/print/");
  if (bare || elektraFloor) {
    return <>{children}</>;
  }

  const editionKnown = navStatus === "ready" && profile != null;
  const kafe = profile?.edition === "kafe";

  type MappedNav = OpsNavCondition & {
    id: string;
    href?: string;
    label: string;
    icon: typeof LayoutDashboard;
    children?: MappedNav[];
    permission?: string;
  };

  function mapShellLink(link: ShellLink): MappedNav {
    const { key, children, href, ...rest } = link;
    const printQueue = href === "/print-queue";
    return {
      ...rest,
      id: key,
      href,
      label: t(key as "buffet"),
      permission: href && !printQueue ? LINK_SCREENS[href] : undefined,
      anyPermission: printQueue
        ? [
            PERMISSIONS.SCREEN_WAITER_KITCHEN,
            PERMISSIONS.SCREEN_SALES,
            PERMISSIONS.SCREEN_KDS,
            PERMISSIONS.TICKETS_LINES,
          ]
        : rest.anyPermission,
      children: children?.map(mapShellLink),
    };
  }

  function filterFnbNavTree(items: MappedNav[], prof: OpsNavProfile): EraOpsNavItem[] {
    const out: EraOpsNavItem[] = [];
    for (const item of items) {
      if (!opsNavRowVisible(item, prof, (p) => allowLink(p, prof))) continue;
      const kids = item.children ? filterFnbNavTree(item.children, prof) : undefined;
      if (!item.href && (!kids || kids.length === 0)) continue;
      out.push({
        id: item.id,
        href: item.href,
        label: item.label,
        icon: item.icon,
        children: kids,
      });
    }
    return out;
  }

  const caps = capsFromProfile(profile);
  const onBuffetRoutes = pathname.startsWith("/admin/buffet");
  // Chef chrome on buffet routes: hide till/floor ops even if outlet also has till.
  const shellCaps: CapFlags = onBuffetRoutes
    ? { till: false, tables: false, buffetPlanner: caps.buffetPlanner }
    : caps;
  const catalog = shellLinksForProfile(shellCaps, profile).map(mapShellLink);
  const navItems: EraOpsNavItem[] =
    elektraFloor || navStatus !== "ready" || !profile ? [] : filterFnbNavTree(catalog, profile);

  const personName =
    navStatus !== "ready"
      ? ""
      : profile?.displayName ||
        (profile?.role === "FB_CASHIER"
          ? t("cashier")
          : profile?.role === "FB_WAITER"
            ? t("waiter")
            : profile?.role === "FB_MANAGER"
              ? t("manager")
              : t("staff"));

  const can = (permission: Permission) =>
    navStatus === "ready" && profile != null && allowLink(permission, profile);

  const profileItems: HeaderProfileMenuItem[] = [];
  if (!profile?.pin) {
    profileItems.push({
      label: t("switchOutlet", { defaultValue: "Switch outlet" }),
      href: "/select-outlet",
    });
  }
  if (can(PERMISSIONS.SCREEN_ADMIN_SETTINGS)) {
    profileItems.push({ label: t("settings"), href: "/admin/settings" });
  }
  if (can(PERMISSIONS.SCREEN_ADMIN_MENU)) {
    profileItems.push({ label: t("menu"), href: "/admin/menu" });
  }
  if (can(PERMISSIONS.SCREEN_ADMIN_ACCESS)) {
    profileItems.push({
      label: t("access", { defaultValue: "Access" }),
      href: "/admin/access",
    });
  }

  return (
    <EraAppRouteShell
      brandTitle={editionKnown ? (kafe ? t("brandKafe") : t("brand")) : ""}
      navItems={navItems}
      headerLeft={
        <div className="flex items-center gap-2">
          <PinOutletSwitch />
        </div>
      }
      profile={
        <HeaderProfileMenu
          displayName={personName}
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
          <FnbHeaderStatus />
          <FnbHeaderPlan edition={profile?.edition ?? null} />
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
      <OfflineReplayBridge />
      <PwaRegister />
      <StaffCardSwitchHost pinSession={profile?.pin === true} />
      {children}
    </EraAppRouteShell>
  );
}
