import type { PublicPricingResponse } from "../public-pricing-types";
import type { PublicSiteSatellite } from "./site-catalog-types";

export type ProductPricingModuleRow = {
  key: string;
  name: string;
  pricePerMonth: number;
  isPremium: boolean;
};

export type ProductPricingModuleGroup = {
  groupKey: string;
  title: string;
  modules: ProductPricingModuleRow[];
};

const FINANCE_BASE_KEYS = new Set([
  "finance_core",
  "finance_gl",
  "finance_documents",
  "finance_inventory",
  "finance_cash_bank",
  "finance_hr_payroll",
  "finance_fixed_assets",
  "finance_manufacturing",
  "finance_tax_nas",
  "finance_consolidation",
]);

const DATA_HUB_PREFIX = "platform_datahub";
const WORKFORCE_PREFIX = "platform_workforce";

function modulesFromIndustryGroup(
  pricing: PublicPricingResponse,
  satelliteKey: string,
): ProductPricingModuleRow[] {
  const group = pricing.industryGroups?.find((g) => g.satelliteKey === satelliteKey);
  if (!group?.modules?.length) return [];
  return group.modules.map((m) => ({
    key: m.key,
    name: m.name,
    pricePerMonth: m.pricePerMonth,
    isPremium: Boolean(m.isPremium),
  }));
}

function modulesFromPricingModules(
  pricing: PublicPricingResponse,
  satelliteKey: string,
): ProductPricingModuleRow[] {
  return (pricing.pricingModules ?? [])
    .filter((m) => (m.satelliteKey ?? "") === satelliteKey)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))
    .map((m) => ({
      key: m.key,
      name: m.name,
      pricePerMonth: m.pricePerMonth,
      isPremium: Boolean(m.isPremium),
    }));
}

function modulesByPrefix(pricing: PublicPricingResponse, prefix: string): ProductPricingModuleRow[] {
  return (pricing.pricingModules ?? [])
    .filter((m) => m.key.startsWith(prefix))
    .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))
    .map((m) => ({
      key: m.key,
      name: m.name,
      pricePerMonth: m.pricePerMonth,
      isPremium: Boolean(m.isPremium),
    }));
}

export function resolveProductPricingModules(
  pricing: PublicPricingResponse,
  product: PublicSiteSatellite,
  groupTitles: { base: string; extended: string; default: string },
): ProductPricingModuleGroup[] {
  if (pricing.unavailable) return [];

  let rows = modulesFromIndustryGroup(pricing, product.satelliteKey);
  if (rows.length === 0) {
    rows = modulesFromPricingModules(pricing, product.satelliteKey);
  }

  if (
    product.satelliteKey === "platform_reference_data" ||
    product.publicSlug === "data-hub" ||
    product.satelliteKey.includes("datahub")
  ) {
    const silver = modulesByPrefix(pricing, "platform_datahub");
    const ref = modulesByPrefix(pricing, "platform_reference");
    rows = [...ref, ...silver].filter(
      (m, i, arr) => arr.findIndex((x) => x.key === m.key) === i,
    );
  }

  if (
    product.satelliteKey.includes("workforce") ||
    product.publicSlug === "workforce" ||
    product.satelliteKey === "platform_workforce"
  ) {
    rows = modulesByPrefix(pricing, WORKFORCE_PREFIX);
  }

  if (rows.length === 0) return [];

  const gateKey = pricing.industryGroups?.find((g) => g.satelliteKey === product.satelliteKey)?.gate
    ?.key;
  rows = rows.filter((m) => m.key !== gateKey);

  if (product.satelliteKey === "finance_core") {
    const base = rows.filter((m) => FINANCE_BASE_KEYS.has(m.key) || !m.isPremium);
    const extended = rows.filter((m) => m.isPremium && !base.some((b) => b.key === m.key));
    const groups: ProductPricingModuleGroup[] = [];
    if (base.length) groups.push({ groupKey: "base", title: groupTitles.base, modules: base });
    if (extended.length) {
      groups.push({ groupKey: "extended", title: groupTitles.extended, modules: extended });
    }
    return groups;
  }

  return [{ groupKey: "default", title: groupTitles.default, modules: rows }];
}