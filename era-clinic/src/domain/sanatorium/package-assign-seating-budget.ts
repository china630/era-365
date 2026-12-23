import { getClinicSettings } from "@/domain/settings/settings.service";
import { PACKAGE_ASSIGN_SEATING_BUDGET_MS_DEFAULT } from "@/domain/sanatorium/package-assign-seating-budget-default";

export { PACKAGE_ASSIGN_SEATING_BUDGET_MS_DEFAULT };

export const PACKAGE_ASSIGN_SEATING_BUDGET_MS_MIN = 10_000;
export const PACKAGE_ASSIGN_SEATING_BUDGET_MS_MAX = 120_000;

export function clampPackageAssignSeatingBudgetMs(raw: number | null | undefined): number {
  const n = raw ?? PACKAGE_ASSIGN_SEATING_BUDGET_MS_DEFAULT;
  return Math.min(
    PACKAGE_ASSIGN_SEATING_BUDGET_MS_MAX,
    Math.max(PACKAGE_ASSIGN_SEATING_BUDGET_MS_MIN, Math.floor(Number(n) || 0)),
  );
}

export async function resolvePackageAssignSeatingBudgetMs(): Promise<number> {
  const settings = await getClinicSettings();
  return clampPackageAssignSeatingBudgetMs(settings.packageAssignSeatingBudgetMs);
}