import { prisma } from "@/lib/prisma";

/** PLU exists in another outlet of this org — not allowed on a new line. */
export class FnbPluWrongOutletError extends Error {
  readonly status = 422;
  readonly code = "PLU_WRONG_OUTLET";
  constructor(
    public readonly plu: string,
    public readonly ticketOutletId: string,
  ) {
    super("Menu PLU belongs to another outlet");
    this.name = "FnbPluWrongOutletError";
  }
}

export type MenuItemPluResolveContext = {
  organizationId: string;
  outletId: string;
  /** When set, legacy cross-outlet lines on this ticket may be reused for the same PLU. */
  ticketId?: string;
};

const itemPickOrder = [
  { active: "desc" as const },
  { category: { sortOrder: "asc" as const } },
  { name: "asc" as const },
  { id: "asc" as const },
];

/**
 * Resolve a menu item for a new ticket line by org + outlet (category.outletId) + PLU.
 * Prefer active items, then stable category sort and name (duplicate PLU per outlet is allowed).
 * Returns undefined when the PLU is unknown — line is stored without menuItemId (existing behavior).
 */
export async function resolveMenuItemIdForPlu(
  pluRaw: string,
  ctx: MenuItemPluResolveContext,
): Promise<string | undefined> {
  const plu = pluRaw.trim();
  if (!plu) return undefined;

  const inOutlet = await prisma.menuItem.findFirst({
    where: {
      organizationId: ctx.organizationId,
      plu,
      category: { outletId: ctx.outletId },
    },
    orderBy: itemPickOrder,
    select: { id: true },
  });
  if (inOutlet) return inOutlet.id;

  if (ctx.ticketId) {
    const legacy = await findLegacyCrossOutletMenuItemId(ctx.ticketId, ctx.outletId, plu);
    if (legacy) return legacy;
  }

  const elsewhere = await prisma.menuItem.findFirst({
    where: {
      organizationId: ctx.organizationId,
      plu,
      NOT: { category: { outletId: ctx.outletId } },
    },
    select: { id: true },
  });
  if (elsewhere) {
    throw new FnbPluWrongOutletError(plu, ctx.outletId);
  }

  return undefined;
}

/** Item already on the ticket from another outlet; reuse only when ticket outlet has no same PLU. */
async function findLegacyCrossOutletMenuItemId(
  ticketId: string,
  ticketOutletId: string,
  plu: string,
): Promise<string | undefined> {
  const line = await prisma.ticketLine.findFirst({
    where: {
      ticketId,
      menuItemId: { not: null },
      menuItem: {
        plu,
        category: { outletId: { not: ticketOutletId } },
      },
    },
    select: { menuItemId: true },
  });
  return line?.menuItemId ?? undefined;
}

/** Outlet-scoped lookup without legacy ticket rule (sold-out pre-check when menuItemId is known). */
export async function lookupMenuItemIdByPluInOutlet(input: {
  organizationId: string;
  outletId: string;
  plu: string;
}): Promise<string | undefined> {
  const plu = input.plu.trim();
  if (!plu) return undefined;
  const row = await prisma.menuItem.findFirst({
    where: {
      organizationId: input.organizationId,
      plu,
      category: { outletId: input.outletId },
    },
    orderBy: itemPickOrder,
    select: { id: true },
  });
  return row?.id;
}