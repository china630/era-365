import { searchFinanceCatalog } from "@era/satellite-kit";
import { recordMenuItemPrice } from "@/lib/menu-price-history";
import { prisma } from "@/lib/prisma";

/** Pull FNB channel prices when a shift opens. Open tickets keep their line price. */
export async function syncFnbChannelPrices(organizationId: string): Promise<number> {
  const found = await searchFinanceCatalog({
    organizationId,
    channel: "FNB",
    limit: 500,
  });
  if (found.source !== "finance") return 0;
  let updated = 0;
  for (const item of found.items) {
    const price = item.unitPrice;
    if (price == null || !Number.isFinite(price)) continue;
    const dishes = await prisma.menuItem.findMany({
      where: { organizationId, financeSku: item.sku },
      select: { id: true, priceAzn: true },
    });
    for (const dish of dishes) {
      if (Number(dish.priceAzn) === price) continue;
      await prisma.$transaction(async (tx) => {
        await tx.menuItem.update({
          where: { id: dish.id },
          data: { priceAzn: price },
        });
        await recordMenuItemPrice(tx, dish.id, price, { reason: "finance-channel" });
      });
      updated += 1;
    }
  }
  return updated;
}