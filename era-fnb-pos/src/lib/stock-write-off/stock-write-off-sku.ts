import type { TicketLineOp } from "@prisma/client";

export type StockLineMenu = {
  recipeSku?: string | null;
  plu?: string | null;
};

export function resolveStockSku(menuItem?: StockLineMenu | null): string | null {
  const recipe = menuItem?.recipeSku?.trim();
  if (recipe) return recipe;
  const plu = menuItem?.plu?.trim();
  if (plu) return plu;
  return null;
}

export function stockPurposeFromLineOp(op: TicketLineOp): "sale" | "comp" | "house_use" {
  if (op === "IKRAM") return "comp";
  if (op === "ZAY") return "house_use";
  return "sale";
}

export function isArtificialLineSku(sku: string | null | undefined): boolean {
  return Boolean(sku?.trim().toLowerCase().startsWith("line-"));
}