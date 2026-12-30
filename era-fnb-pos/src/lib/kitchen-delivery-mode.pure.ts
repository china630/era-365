import type { KitchenDeliveryMode } from "@prisma/client";

export function deliveryModeUsesScreen(mode: KitchenDeliveryMode): boolean {
  return mode === "SCREEN" || mode === "BOTH";
}

export function deliveryModeUsesPrint(mode: KitchenDeliveryMode): boolean {
  return mode === "PRINT" || mode === "BOTH";
}