/**
 * ERA Lab Kafe overlay — VÖEN 0123456789 / ERA ID 100000.
 * Idempotent upsert on that org only. Does not wipe other tenants. Never demo-org.
 *
 *   npm run db:seed:demo
 * Requires orch lab org (npx tsx …/seed-lab-demo-org.ts) then:
 *   ERA_LAB_DEMO_ORGANIZATION_ID=<uuid>
 *   or CONTROL_PLANE_SERVICE_TOKEN + orch URL to resolve orgNo 100000.
 */
import { Prisma, PrismaClient } from "@prisma/client";
import { ERA_LAB_DEMO } from "@era/contracts/lab-demo";
import { resolveLabDemoCredentials } from "@era/contracts/lab-demo-server";
import {
  enterSatelliteTenant,
  hashPassword,
  isProductionRuntime,
  isSentinelOrganizationId,
} from "@era/satellite-kit";
import {
  asSatellitePrisma,
  createSatelliteTenantExtension,
} from "@era/satellite-kit/tenancy";
import { ensureSystemFnbRoles } from "../src/lib/auth/ensure-system-fnb-roles";
import { hashStaffPin } from "../src/lib/labor-pin";
import { recordMenuItemPrice } from "../src/lib/menu-price-history";

const base = new PrismaClient();
const prisma = asSatellitePrisma(
  base.$extends(createSatelliteTenantExtension(Prisma as never) as never) as unknown as PrismaClient,
);

async function resolveLabOrganizationId(): Promise<string> {
  const envId = process.env.ERA_LAB_DEMO_ORGANIZATION_ID?.trim();
  if (envId) {
    if (isSentinelOrganizationId(envId)) {
      throw new Error("ERA_LAB_DEMO_ORGANIZATION_ID must be a real org UUID");
    }
    return envId;
  }
  const orch = (
    process.env.ORCH_API_URL ||
    process.env.NEXT_PUBLIC_ORCH_API_URL ||
    "http://127.0.0.1:4000"
  ).replace(/\/$/, "");
  const token =
    process.env.CONTROL_PLANE_SERVICE_TOKEN?.trim() || // managed-secrets-env:allow operator env, not the prod process
    process.env.SATELLITE_EVENT_SERVICE_TOKEN?.trim() || // managed-secrets-env:allow operator env, not the prod process
    "";
  if (!token) {
    throw new Error(
      "Set ERA_LAB_DEMO_ORGANIZATION_ID or CONTROL_PLANE_SERVICE_TOKEN to resolve ERA ID 100000",
    );
  }
  const res = await fetch(
    `${orch}/internal/v1/organizations/by-public-number/${ERA_LAB_DEMO.publicOrgNumber}`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        "x-service-token": token,
      },
    },
  );
  if (!res.ok) {
    throw new Error(
      `Lab org ERA ID ${ERA_LAB_DEMO.publicOrgNumber} not found (${res.status}). Run orch seed-lab-demo-org.ts first.`,
    );
  }
  const data = (await res.json()) as { organizationId?: string };
  const id = data.organizationId?.trim() ?? "";
  if (!id || isSentinelOrganizationId(id)) {
    throw new Error("Orch returned an invalid lab organizationId");
  }
  return id;
}

async function main() {
  const organizationId = await resolveLabOrganizationId();
  enterSatelliteTenant({ organizationId });

  await ensureSystemFnbRoles(prisma, organizationId, "kafe");

  const { ensureDefaultLineOpReasons } = await import("../src/lib/line-op-reason-seed");
  await ensureDefaultLineOpReasons(organizationId);

  const managerRole = await prisma.role.findFirstOrThrow({
    where: { code: "FB_MANAGER" },
  });

  const labCreds = resolveLabDemoCredentials();
  const resetPassword =
    process.argv.includes("--reset-password") &&
    (!isProductionRuntime() ||
      process.argv.includes("--i-know-this-resets-prod"));
  if (
    process.argv.includes("--reset-password") &&
    isProductionRuntime() &&
    !process.argv.includes("--i-know-this-resets-prod")
  ) {
    throw new Error(
      "In production, --reset-password also requires --i-know-this-resets-prod",
    );
  }
  const ownerHash = await hashPassword(labCreds.ownerPassword);
  const existingOwner = await prisma.user.findUnique({
    where: {
      organizationId_login: {
        organizationId,
        login: ERA_LAB_DEMO.ownerLogin,
      },
    },
  });
  if (existingOwner) {
    await prisma.user.update({
      where: { id: existingOwner.id },
      data: {
        email: ERA_LAB_DEMO.ownerEmail,
        roleId: managerRole.id,
        fullName: "ERA Lab Owner",
        ...(resetPassword ? { passwordHash: ownerHash } : {}),
      },
    });
  } else {
    await prisma.user.create({
      data: {
        login: ERA_LAB_DEMO.ownerLogin,
        email: ERA_LAB_DEMO.ownerEmail,
        fullName: "ERA Lab Owner",
        passwordHash: ownerHash,
        roleId: managerRole.id,
      },
    });
  }

  await prisma.fnbOrgProfile.upsert({
    where: { organizationId },
    create: {
      edition: "kafe",
      hotelMode: false,
      enabledPresets: ["cafe"],
      waiterPinPacks: 1,
      activeModules: ["industry_fnb_pos", "fnb_waiter_pin"],
    },
    update: {
      edition: "kafe",
      hotelMode: false,
      enabledPresets: ["cafe"],
      waiterPinPacks: 1,
      activeModules: ["industry_fnb_pos", "fnb_waiter_pin"],
    },
  });

  const outlet = await prisma.outlet.upsert({
    where: { organizationId_code: { organizationId, code: "KAFE" } },
    update: {
      name: ERA_LAB_DEMO.cafeName,
      publicSlug: "era-lab-kafe",
      active: true,
      shapeHint: "cafe",
      capTill: true,
      capTables: true,
      capBuffetPlanner: false,
    },
    create: {
      organizationId,
      code: "KAFE",
      name: ERA_LAB_DEMO.cafeName,
      publicSlug: "era-lab-kafe",
      shapeHint: "cafe",
      capTill: true,
      capTables: true,
      capBuffetPlanner: false,
    },
  });

  const phantom = await prisma.outlet.findFirst({
    where: { organizationId, code: "RESTAURANT" },
  });
  if (phantom) {
    const openShifts = await prisma.posShift.count({
      where: { outletId: phantom.id, status: "OPEN" },
    });
    if (openShifts === 0) {
      await prisma.outlet.delete({ where: { id: phantom.id } });
    } else {
      await prisma.outlet.update({
        where: { id: phantom.id },
        data: { active: false },
      });
    }
  }

  const hallNames = ["Əsas", "Terras", "VIP"] as const;
  const halls = [];
  for (const [index, name] of hallNames.entries()) {
    const existing = await prisma.posHall.findFirst({
      where: { outletId: outlet.id, name },
    });
    halls.push(
      existing ??
        (await prisma.posHall.create({
          data: { organizationId, outletId: outlet.id, name, sortOrder: index + 1 },
        })),
    );
  }

  for (let n = 1; n <= 30; n += 1) {
    const code = String(n).padStart(2, "0");
    const hall = halls[n <= 20 ? 0 : n <= 26 ? 1 : 2]!;
    await prisma.posTable.upsert({
      where: { outletId_code: { outletId: outlet.id, code } },
      update: { hallId: hall.id },
      create: {
        outletId: outlet.id,
        hallId: hall.id,
        code,
        name: `Masa ${code}`,
        seats: 4,
      },
    });
  }

  const extraOutlets = [
    { code: "DISCO", name: "Disco Bar", slug: "era-lab-disco" },
    { code: "XUDMANI", name: "Xudmani Kafe", slug: "era-lab-xudmani" },
  ];
  for (const extra of extraOutlets) {
    const row = await prisma.outlet.upsert({
      where: { organizationId_code: { organizationId, code: extra.code } },
      update: { name: extra.name, active: true, capTill: true, capTables: true },
      create: {
        organizationId,
        code: extra.code,
        name: extra.name,
        publicSlug: extra.slug,
        shapeHint: extra.code === "DISCO" ? "restaurant" : "cafe",
        capTill: true,
        capTables: true,
        capBuffetPlanner: false,
      },
    });
    for (let n = 1; n <= 8; n += 1) {
      const code = String(n).padStart(2, "0");
      await prisma.posTable.upsert({
        where: { outletId_code: { outletId: row.id, code } },
        update: {},
        create: {
          outletId: row.id,
          code,
          name: `Masa ${code}`,
          seats: 4,
        },
      });
    }
  }

  await prisma.staffRoster.upsert({
    where: {
      organizationId_staffCode: { organizationId, staffCode: "CASHIER-01" },
    },
    update: {
      ...(resetPassword
        ? { pinHash: await hashStaffPin(labCreds.cashierPin) }
        : {}),
      pinRole: "CASHIER",
      outletId: outlet.id,
      active: true,
      fullName: "Lab Cashier",
    },
    create: {
      staffCode: "CASHIER-01",
      fullName: "Lab Cashier",
      pinHash: await hashStaffPin(labCreds.cashierPin),
      pinRole: "CASHIER",
      outletId: outlet.id,
      active: true,
    },
  });

  await prisma.staffRoster.upsert({
    where: {
      organizationId_staffCode: { organizationId, staffCode: "WAITER-01" },
    },
    update: {
      ...(resetPassword
        ? { pinHash: await hashStaffPin(labCreds.waiterPin) }
        : {}),
      pinRole: "WAITER",
      outletId: outlet.id,
      active: true,
      fullName: "Lab Waiter",
    },
    create: {
      staffCode: "WAITER-01",
      fullName: "Lab Waiter",
      pinHash: await hashStaffPin(labCreds.waiterPin),
      pinRole: "WAITER",
      outletId: outlet.id,
      active: true,
    },
  });

  const cat =
    (await prisma.menuCategory.findFirst({
      where: { outletId: outlet.id, name: "Əsas" },
    })) ??
    (await prisma.menuCategory.create({
      data: {
        outletId: outlet.id,
        name: "Əsas",
        code: "ESAS",
        sortOrder: 1,
      },
    }));

  const dishes: Array<{ plu: string; name: string; priceAzn: number }> = [
    { plu: "KAFE-001", name: "Dönər", priceAzn: 6 },
    { plu: "KAFE-002", name: "Çay", priceAzn: 1.5 },
    { plu: "KAFE-003", name: "Qəhvə", priceAzn: 3 },
  ];

  for (const d of dishes) {
    const item = await prisma.menuItem.upsert({
      where: { categoryId_plu: { categoryId: cat.id, plu: d.plu } },
      update: { name: d.name, priceAzn: d.priceAzn },
      create: {
        categoryId: cat.id,
        plu: d.plu,
        name: d.name,
        priceAzn: d.priceAzn,
      },
    });
    const open = await prisma.menuItemPrice.findFirst({
      where: { menuItemId: item.id, effectiveTo: null },
    });
    if (!open) {
      await recordMenuItemPrice(prisma, item.id, d.priceAzn, {
        reason: "lab-demo",
      });
    }
  }

  console.log(
    `era-fnb-pos lab kafe OK org=${organizationId} login=${ERA_LAB_DEMO.ownerLogin} orgNo=${ERA_LAB_DEMO.publicOrgNumber} (PINs in tmp/era-local-credentials.md)`,
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => base.$disconnect());
