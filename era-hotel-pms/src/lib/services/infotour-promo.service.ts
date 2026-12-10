import type { Prisma, SellableChargeMode, StayExtrasPayer } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { requestOrganizationId } from '@/lib/request-organization';
import { notifyClinicGroupPlacement, type ClinicGroupGuest } from '@/lib/integration/clinic-group-hold-bridge';
import { stayCheckIn } from '@/lib/hotel-calendar';
import { recordHotelAudit } from '@/lib/satellite-audit';
import {
  buildPromoGroupEnvelope,
  isInfotourPromo,
  parseRoomingCsv,
  postTourReport,
  chargeRoleFromSystemRole,
  routeInfotourCharge,
  shouldReleaseUnusedRooms,
  type InfotourChargeRole,
  type InfotourVariant,
  type PostTourLine,
  type RoomingRow,
} from '@/lib/services/infotour-variant';

export type InfotourVariantInput = {
  code: string;
  name: string;
  ratePlanId?: string | null;
  maxNights?: number | null;
  includedProcedureCount?: number | null;
  chargeMode: SellableChargeMode;
  compReason?: string | null;
  extrasPayer?: StayExtrasPayer;
  autoReleaseHours?: number | null;
  contentSourceCode?: string | null;
};

function toVariant(row: {
  code: string;
  name: string;
  family: 'INFOTUR' | 'MEDICAL';
  maxNights: number | null;
  includedProcedureCount: number | null;
  chargeMode: SellableChargeMode;
  compReason: string | null;
  extrasPayer: StayExtrasPayer;
  autoReleaseHours: number | null;
  contentSourceCode: string | null;
}): InfotourVariant {
  return row;
}

export async function upsertInfotourVariant(input: InfotourVariantInput) {
  const org = requestOrganizationId();
  const code = input.code.trim().toUpperCase();
  const data = {
    name: input.name.trim(),
    family: 'INFOTUR' as const,
    active: true,
    ratePlanId: input.ratePlanId ?? null,
    maxNights: input.maxNights ?? null,
    includedProcedureCount: input.includedProcedureCount ?? null,
    chargeMode: input.chargeMode,
    compReason: input.compReason ?? null,
    extrasPayer: input.extrasPayer ?? 'STAY',
    autoReleaseHours: input.autoReleaseHours ?? null,
    contentSourceCode: input.contentSourceCode?.trim().toUpperCase() || null,
  };
  return prisma.hotelSellablePackage.upsert({
    where: { organizationId_code: { organizationId: org, code } },
    create: { organizationId: org, code, ...data },
    update: data,
  });
}

export async function loadInfotourVariantByRatePlan(ratePlanId: string): Promise<InfotourVariant | null> {
  const catalog = prisma.hotelSellablePackage;
  if (!catalog?.findFirst || !ratePlanId) return null;
  const org = requestOrganizationId();
  const row = await catalog.findFirst({
    where: { organizationId: org, family: "INFOTUR", active: true, ratePlanId },
  });
  if (!row) return null;
  return toVariant(row);
}

/** Desk and night-audit posts: promo package lines stay at zero with a list-cost reason. */
export async function adjustInfotourDeskCharge(input: {
  ratePlanId: string | null;
  systemRole: string | null;
  code: string;
  description: string;
  amount: number;
  folioType?: "GUEST" | "AGENCY" | "COMPANY";
}): Promise<{
  amount: number;
  folioType?: "GUEST" | "AGENCY" | "COMPANY";
  adjustmentReason?: string;
} | null> {
  if (!input.ratePlanId) return null;
  const variant = await loadInfotourVariantByRatePlan(input.ratePlanId);
  if (!variant || !isInfotourPromo(variant)) return null;
  const role = chargeRoleFromSystemRole(input.systemRole, input.code, input.description);
  const routed = routeInfotourCharge(variant, role, input.amount);
  return {
    amount: routed.amount,
    folioType: routed.folio === "GUEST" ? "GUEST" : input.folioType,
    adjustmentReason:
      routed.billingMode === "COMP" ? compReasonWithList(routed.compReason, routed.listAmount) : undefined,
  };
}

export async function loadInfotourVariant(code: string): Promise<InfotourVariant | null> {
  const org = requestOrganizationId();
  const row = await prisma.hotelSellablePackage.findFirst({
    where: { organizationId: org, code: code.trim().toUpperCase(), family: 'INFOTUR', active: true },
  });
  if (!row) return null;
  return toVariant(row);
}

export async function ensurePromoGroup(input: {
  groupCode: string;
  name: string;
  validFrom: string;
  validTo: string;
  lines: Array<{ roomTypeId: string; quantity: number; ratePlanId?: string | null }>;
  ratePlanCode: string;
}) {
  const org = requestOrganizationId();
  const draft = buildPromoGroupEnvelope({
    groupCode: input.groupCode,
    name: input.name,
    validFrom: input.validFrom,
    validTo: input.validTo,
    lines: input.lines.map((line) => ({ roomTypeCode: line.roomTypeId, quantity: line.quantity })),
    ratePlanCode: input.ratePlanCode,
  });
  const from = new Date(`${input.validFrom}T00:00:00.000Z`);
  const to = new Date(`${input.validTo}T00:00:00.000Z`);
  const block = await prisma.allotmentBlock.upsert({
    where: { organizationId_code: { organizationId: org, code: draft.groupCode } },
    create: {
      organizationId: org,
      code: draft.groupCode,
      name: draft.name,
      status: 'DEFINITE',
      validFrom: from,
      validTo: to,
    },
    update: { name: draft.name, status: 'DEFINITE', validFrom: from, validTo: to },
  });
  await prisma.allotmentBlockLine.deleteMany({ where: { allotmentBlockId: block.id, organizationId: org } });
  if (input.lines.length > 0) {
    await prisma.allotmentBlockLine.createMany({
      data: input.lines.map((line) => ({
        organizationId: org,
        allotmentBlockId: block.id,
        roomTypeId: line.roomTypeId,
        quantity: line.quantity,
        ratePlanId: line.ratePlanId ?? null,
      })),
    });
  }
  const group = await prisma.reservationGroup.upsert({
    where: { organizationId_code: { organizationId: org, code: draft.groupCode } },
    create: {
      organizationId: org,
      code: draft.groupCode,
      name: draft.name,
      allotmentBlockId: block.id,
      checkInDate: from,
      checkOutDate: to,
    },
    update: {
      name: draft.name,
      allotmentBlockId: block.id,
      checkInDate: from,
      checkOutDate: to,
    },
  });
  return { blockId: block.id, groupId: group.id, groupCode: draft.groupCode };
}

export type PromoStayInput = {
  row: RoomingRow;
  groupId: string;
  groupCode: string;
  roomTypeId: string;
  ratePlanId: string;
  checkInDate: Date;
  checkOutDate: Date;
  billingMode: 'NORMAL' | 'COMP';
  variantCode: string;
};

export async function importPromoRoomingList(input: {
  groupCode: string;
  variantCode: string;
  csvText?: string;
  rows?: RoomingRow[];
  checkInDate: Date;
  checkOutDate: Date;
  createStay: (stay: PromoStayInput) => Promise<{ reservationId: string; guestKey: string }>;
  notifyClinic?: typeof notifyClinicGroupPlacement;
}): Promise<{
  created: number;
  errors: string[];
  clinic: { skipped: boolean; placed?: number; error?: string };
}> {
  const variant = await loadInfotourVariant(input.variantCode);
  if (!variant) throw new Error('INFOTOUR_VARIANT_NOT_FOUND');
  const rows = input.rows ?? parseRoomingCsv(input.csvText ?? '');
  const org = requestOrganizationId();
  const group = await prisma.reservationGroup.findFirst({
    where: { organizationId: org, code: input.groupCode },
  });
  if (!group) throw new Error('GROUP_NOT_FOUND');
  const errors: string[] = [];
  const members: ClinicGroupGuest[] = [];
  let created = 0;
  for (const row of rows) {
    const roomType = await prisma.roomType.findFirst({
      where: { organizationId: org, code: row.roomType.trim().toUpperCase() },
      select: { id: true },
    });
    if (!roomType) {
      errors.push(`ROOM_TYPE:${row.roomType}`);
      continue;
    }
    const plan = await prisma.ratePlan.findFirst({
      where: { organizationId: org, code: variant.code },
      select: { id: true },
    });
    if (!plan) {
      errors.push(`RATE_PLAN:${variant.code}`);
      continue;
    }
    const stay = await input.createStay({
      row,
      groupId: group.id,
      groupCode: input.groupCode,
      roomTypeId: roomType.id,
      ratePlanId: plan.id,
      checkInDate: input.checkInDate,
      checkOutDate: input.checkOutDate,
      billingMode: isInfotourPromo(variant) ? 'COMP' : 'NORMAL',
      variantCode: variant.code,
    });
    created += 1;
    members.push({
      key: stay.guestKey,
      displayName: row.name,
      hotelReservationId: stay.reservationId,
      phone: row.phone,
    });
  }
  const notify = input.notifyClinic ?? notifyClinicGroupPlacement;
  const clinic = await notify({ organizationId: org, groupCode: input.groupCode, members });
  return { created, errors, clinic };
}

export function chargeForVariant(variant: InfotourVariant, role: InfotourChargeRole, listAmount: number) {
  return routeInfotourCharge(variant, role, listAmount);
}

export async function promoPostTour(groupCode: string) {
  const org = requestOrganizationId();
  const stays = await prisma.reservation.findMany({
    where: { organizationId: org, group: { code: groupCode } },
    select: {
      id: true,
      billingMode: true,
      folios: {
        select: {
          type: true,
          charges: {
            select: {
              amount: true,
              description: true,
              adjustmentReason: true,
              revenueCode: { select: { systemRole: true, code: true } },
            },
          },
        },
      },
    },
  });
  const lines: PostTourLine[] = [];
  for (const stay of stays) {
    for (const folio of stay.folios) {
      for (const charge of folio.charges) {
        const role = chargeRoleFromSystemRole(
          charge.revenueCode.systemRole,
          charge.revenueCode.code,
          charge.description,
        );
        const amount = Number(charge.amount);
        const comp = stay.billingMode === 'COMP' && (charge.adjustmentReason || amount === 0);
        lines.push({
          role,
          listAmount: comp ? listFromReason(charge.adjustmentReason, amount) : amount,
          postedAmount: amount,
          folio: folio.type === 'GUEST' ? 'GUEST' : folio.type === 'COMPANY' ? 'COMPANY' : 'STAY',
        });
      }
    }
  }
  return postTourReport(lines);
}

function listFromReason(reason: string | null, posted: number): number {
  if (!reason) return posted;
  const match = /list=([0-9]+(?:\.[0-9]+)?)/i.exec(reason);
  return match ? Number(match[1]) : posted;
}

/**
 * Cut unused promo allotment rooms once the variant's auto-release cutoff
 * has passed. Arrival is the property check-in instant of the block's first day.
 * A second run finds the quantity already equal to pickup and writes nothing.
 */
export async function releaseDuePromoAllotments(now = new Date()): Promise<{
  updated: number;
  codes: string[];
}> {
  const catalog = prisma.hotelSellablePackage;
  if (!catalog?.findMany) return { updated: 0, codes: [] };
  const org = requestOrganizationId();
  const packages = await catalog.findMany({
    where: {
      organizationId: org,
      family: 'INFOTUR',
      active: true,
      autoReleaseHours: { not: null },
      ratePlanId: { not: null },
    },
    select: { ratePlanId: true, autoReleaseHours: true },
  });
  const hoursByRate = new Map<string, number>();
  for (const row of packages) {
    if (row.ratePlanId && row.autoReleaseHours != null) {
      hoursByRate.set(row.ratePlanId, row.autoReleaseHours);
    }
  }
  if (hoursByRate.size === 0) return { updated: 0, codes: [] };
  const lines = await prisma.allotmentBlockLine.findMany({
    where: {
      organizationId: org,
      ratePlanId: { in: [...hoursByRate.keys()] },
      allotmentBlock: { status: { in: ['TENTATIVE', 'DEFINITE'] } },
    },
    include: {
      allotmentBlock: { select: { id: true, code: true, validFrom: true } },
    },
  });
  if (lines.length === 0) return { updated: 0, codes: [] };
  const blockIds = [...new Set(lines.map((line) => line.allotmentBlockId))];
  const stays = await prisma.reservation.findMany({
    where: {
      organizationId: org,
      status: { notIn: ['CANCELLED', 'NO_SHOW'] },
      group: { allotmentBlockId: { in: blockIds } },
    },
    select: { roomTypeId: true, group: { select: { allotmentBlockId: true } } },
  });
  const picked = new Map<string, number>();
  for (const stay of stays) {
    const blockId = stay.group?.allotmentBlockId;
    if (!blockId) continue;
    const key = `${blockId}:${stay.roomTypeId}`;
    picked.set(key, (picked.get(key) ?? 0) + 1);
  }
  const touched = new Map<string, { code: string; lines: Array<{ id: string; from: number; to: number }> }>();
  let updated = 0;
  for (const line of lines) {
    const hours = line.ratePlanId ? hoursByRate.get(line.ratePlanId) ?? null : null;
    const decision = shouldReleaseUnusedRooms({
      arrivalAt: stayCheckIn(line.allotmentBlock.validFrom),
      now,
      autoReleaseHours: hours,
      held: line.quantity,
      picked: picked.get(`${line.allotmentBlockId}:${line.roomTypeId}`) ?? 0,
    });
    if (!decision.release) continue;
    await prisma.allotmentBlockLine.update({
      where: { id: line.id },
      data: { quantity: decision.nextHeld },
    });
    updated += 1;
    const bucket = touched.get(line.allotmentBlockId) ?? {
      code: line.allotmentBlock.code,
      lines: [],
    };
    bucket.lines.push({ id: line.id, from: line.quantity, to: decision.nextHeld });
    touched.set(line.allotmentBlockId, bucket);
  }
  for (const [blockId, bucket] of touched) {
    await recordHotelAudit({ userId: null }, 'AllotmentBlock', blockId, 'AUTO_RELEASE', {
      code: bucket.code,
      lines: bucket.lines,
    });
  }
  return { updated, codes: [...touched.values()].map((bucket) => bucket.code) };
}

export async function releaseUnusedPromoRooms(input: {
  allotmentBlockId: string;
  arrivalAt: Date;
  now?: Date;
  autoReleaseHours: number | null;
  pickedByRoomType: Record<string, number>;
}): Promise<{ updated: number }> {
  const org = requestOrganizationId();
  const lines = await prisma.allotmentBlockLine.findMany({
    where: { organizationId: org, allotmentBlockId: input.allotmentBlockId },
  });
  let updated = 0;
  for (const line of lines) {
    const picked = input.pickedByRoomType[line.roomTypeId] ?? 0;
    const decision = shouldReleaseUnusedRooms({
      arrivalAt: input.arrivalAt,
      now: input.now ?? new Date(),
      autoReleaseHours: input.autoReleaseHours,
      held: line.quantity,
      picked,
    });
    if (!decision.release) continue;
    await prisma.allotmentBlockLine.update({
      where: { id: line.id },
      data: { quantity: decision.nextHeld },
    });
    updated += 1;
  }
  return { updated };
}

export function compReasonWithList(reason: string | null, listAmount: number): string {
  const base = (reason ?? 'infotour-promo').trim();
  return `${base}; list=${listAmount.toFixed(2)}`;
}

export type { Prisma };
