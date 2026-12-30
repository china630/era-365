/**
 * Extends integration-test org rows on erafnb_ci for manual PR1 browser walkthrough.
 * Run after `npm run test:integration` once, or when ORG_A outlet T-a already exists.
 */
import { PrismaClient } from "@prisma/client";
import { enterSatelliteTenant } from "@era/satellite-kit";
import {
  ROLE_CODES,
  serializePermissions,
  waiterPermissions,
} from "../../src/lib/auth/permissions";
import { ensureSystemFnbRoles } from "../../src/lib/auth/ensure-system-fnb-roles";
import { recordMenuItemPrice } from "../../src/lib/menu-price-history";

const ORG_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const prisma = new PrismaClient();

async function main() {
  enterSatelliteTenant({ organizationId: ORG_A });
  await ensureSystemFnbRoles(prisma, ORG_A, "kafe");
  const waiterRole = await prisma.role.findFirst({
    where: { organizationId: ORG_A, code: ROLE_CODES.WAITER },
  });
  if (waiterRole) {
    await prisma.role.update({
      where: { id: waiterRole.id },
      data: { permissionsJson: serializePermissions(waiterPermissions("kafe")) },
    });
  }
  const outlet = await prisma.outlet.findFirst({
    where: { organizationId: ORG_A, code: "T-a" },
  });
  if (!outlet) {
    throw new Error("Outlet T-a missing — run npm run test:integration first");
  }
  await prisma.fnbOrgProfile.upsert({
    where: { organizationId: ORG_A },
    create: {
      organizationId: ORG_A,
      edition: "kafe",
      hotelMode: false,
      enabledPresets: [],
      waiterPinPacks: 1,
      activeModules: [],
      businessDayStart: "06:00",
    },
    update: { edition: "kafe" },
  });
  await prisma.posTable.upsert({
    where: { outletId_code: { outletId: outlet.id, code: "01" } },
    create: {
      organizationId: ORG_A,
      outletId: outlet.id,
      code: "01",
      name: "01",
      seats: 4,
      posX: 0,
      posY: 0,
    },
    update: {},
  });
  const cat =
    (await prisma.menuCategory.findFirst({ where: { outletId: outlet.id, code: "MAIN" } })) ??
    (await prisma.menuCategory.create({
      data: {
        organizationId: ORG_A,
        outletId: outlet.id,
        name: "Main",
        code: "MAIN",
        sortOrder: 1,
      },
    }));
  const plu = "BRW-PR1";
  const item = await prisma.menuItem.upsert({
    where: { categoryId_plu: { categoryId: cat.id, plu } },
    create: {
      organizationId: ORG_A,
      categoryId: cat.id,
      plu,
      name: "Browser Tea",
      priceAzn: 3.5,
    },
    update: { name: "Browser Tea", priceAzn: 3.5 },
  });
  if (!(await prisma.menuItemPrice.findFirst({ where: { menuItemId: item.id, effectiveTo: null } }))) {
    await recordMenuItemPrice(prisma, item.id, 3.5, { reason: "pr1-browser-seed" });
  }
  console.log("pr1-browser-floor-seed: ok");
}

main().finally(() => prisma.$disconnect());