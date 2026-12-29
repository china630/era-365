import type { MaintenanceScopeId } from "./types";

/**
 * Maps a maintenance scope toggle to Traefik router + backend service names
 * from traefik/dynamic/dynamic.yml (file provider). Single source — do not
 * duplicate scope lists in orchestrator UI or shell scripts.
 */
export type MaintenanceTraefikTarget = {
  /** Router key in dynamic.yml (e.g. clinic, hotel-pms) */
  router: string;
  /** Overrides service from dynamic.yml when scope maps to another backend (e.g. hr → finance-web). */
  serviceOverride?: string;
};

export type MaintenanceScopeDefinition = {
  id: MaintenanceScopeId;
  /** i18n label key under superAdmin.maintenance.scopes.* */
  labelKey: string;
  targets: MaintenanceTraefikTarget[];
};

/** Routers that stay reachable when scope `global` is on (platform kill-switch). */
export const MAINTENANCE_GLOBAL_EXEMPT_ROUTERS = [
  "orchestrator-platform",
  "http-to-https",
] as const;

const T = (router: string, serviceOverride?: string): MaintenanceTraefikTarget => ({
  router,
  ...(serviceOverride ? { serviceOverride } : {}),
});

/** Extra routers covered when scope `global` is enabled (service resolved from dynamic.yml). */
export const MAINTENANCE_GLOBAL_EXTRA_ROUTERS = [
  "site-apex",
  "site-www",
  "orchestrator-app",
  "orchestrator-api",
  "data-hub",
  "finance-web",
  "finance-api",
  "hotel-pms",
  "fnb-pos",
  "retail-pos",
  "logistics",
  "construction",
  "crm",
  "auto-service",
  "wholesale",
  "clinic",
  "bank",
  "dbo",
  "tablet-apps",
] as const;

export const MAINTENANCE_SCOPE_DEFINITIONS: MaintenanceScopeDefinition[] = [
  {
    id: "global",
    labelKey: "global",
    targets: [],
  },
  {
    id: "clinic",
    labelKey: "clinic",
    targets: [T("clinic")],
  },
  {
    id: "hotel",
    labelKey: "hotel",
    targets: [T("hotel-pms")],
  },
  {
    id: "fnb",
    labelKey: "fnb",
    targets: [T("fnb-pos")],
  },
  {
    id: "finance",
    labelKey: "finance",
    targets: [T("finance-web"), T("finance-api")],
  },
  {
    id: "crm",
    labelKey: "crm",
    targets: [T("crm")],
  },
  {
    id: "hr",
    labelKey: "hr",
    targets: [T("finance-web")],
  },
  {
    id: "warehouse",
    labelKey: "warehouse",
    targets: [T("logistics")],
  },
  {
    id: "procurement",
    labelKey: "procurement",
    targets: [T("wholesale")],
  },
];

/** All routable targets for overlay generation (unique by router). */
export function maintenanceTraefikTargetsForState(
  enabledScopeIds: Set<MaintenanceScopeId>,
): MaintenanceTraefikTarget[] {
  const byRouter = new Map<string, MaintenanceTraefikTarget>();

  const enableGlobal = enabledScopeIds.has("global");
  if (enableGlobal) {
    for (const def of MAINTENANCE_SCOPE_DEFINITIONS) {
      if (def.id === "global") continue;
      for (const target of def.targets) {
        if (
          MAINTENANCE_GLOBAL_EXEMPT_ROUTERS.includes(
            target.router as (typeof MAINTENANCE_GLOBAL_EXEMPT_ROUTERS)[number],
          )
        ) {
          continue;
        }
        byRouter.set(target.router, target);
      }
    }
    for (const router of MAINTENANCE_GLOBAL_EXTRA_ROUTERS) {
      if (
        MAINTENANCE_GLOBAL_EXEMPT_ROUTERS.includes(
          router as (typeof MAINTENANCE_GLOBAL_EXEMPT_ROUTERS)[number],
        )
      ) {
        continue;
      }
      const fromDef = MAINTENANCE_SCOPE_DEFINITIONS.flatMap((d) => d.targets).find(
        (t) => t.router === router,
      );
      byRouter.set(router, fromDef ?? { router });
    }
  }

  for (const def of MAINTENANCE_SCOPE_DEFINITIONS) {
    if (def.id === "global" || !enabledScopeIds.has(def.id)) continue;
    for (const target of def.targets) {
      byRouter.set(target.router, target);
    }
  }

  return [...byRouter.values()];
}