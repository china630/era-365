import { Controller, Get, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { createReservation, listReservations } from '@/lib/services/reservation.service';
import { collectStayOperationalGaps } from '@/lib/services/stay-operational-readiness.service';
import type { ReservationStatus } from '@prisma/client';
import { reservationPaymentMethodSchema } from '@/lib/reservation-full-patch.schema';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { resolveRestrictionOverride } from '@/lib/auth/restriction-override';
import { nestHeader } from "../../bridge";

const createSchema = z.object({
  roomTypeId: z.string().uuid(),
  givenRoomTypeId: z.string().uuid().optional(),
  guestId: z.string().uuid(),
  ratePlanId: z.string().uuid(),
  mealPlanId: z.string().uuid().optional(),
  roomId: z.string().uuid().optional(),
  sourceId: z.string().uuid().optional(),
  agencyId: z.string().uuid().optional(),
  walkInProfileCode: z.string().max(40).nullable().optional(),
  companyId: z.string().uuid().optional(),
  salesContractId: z.string().uuid().optional(),
  roomPayer: z.enum(['GUEST', 'AGENCY', 'COMPANY']).optional(),
  commissionBasis: z.enum(['GROSS', 'NET']).optional(),
  checkInDate: z.coerce.date(),
  checkOutDate: z.coerce.date(),
  paymentMethod: reservationPaymentMethodSchema,
  partyBillingMode: z.enum(['PRIMARY', 'EQUAL']).optional(),
  adults: z.number().int().min(0).optional(),
  children11_6: z.number().int().min(0).optional(),
  children5_2: z.number().int().min(0).optional(),
  children1_0: z.number().int().min(0).optional(),
  shareEligible: z.boolean().optional(),
  market: z.string().nullable().optional(),
  segment: z.string().nullable().optional(),
  vipType: z.string().nullable().optional(),
  tripReason: z.string().nullable().optional(),
  booker: z.string().nullable().optional(),
  guestRep: z.string().nullable().optional(),
  paidBy: z.string().nullable().optional(),
  voucherNo: z.string().nullable().optional(),
  resNo: z.string().nullable().optional(),
  shareNo: z.string().nullable().optional(),
  optionDate: z.coerce.date().nullable().optional(),
  optionState: z.string().nullable().optional(),
  salesProject: z.string().nullable().optional(),
  specialStates: z.string().nullable().optional(),
  resGroup: z.string().nullable().optional(),
  colorCode: z.string().nullable().optional(),
  preferredLocation: z.string().nullable().optional(),
  preferredBed: z.string().nullable().optional(),
  contractRef: z.string().nullable().optional(),
  creditLimitAzn: z.number().min(0).nullable().optional(),
  rateType: z.string().nullable().optional(),
  accomType: z.string().nullable().optional(),
  billingMode: z.enum(['NORMAL', 'COMP', 'HOUSE']).optional(),
  recordType: z.string().nullable().optional(),
  useManualRate: z.boolean().optional(),
  manualDailyRate: z.number().nullable().optional(),
  discountPercent: z.number().min(0).max(100).nullable().optional(),
  discountActive: z.boolean().optional(),
  restrictionOverride: z.boolean().optional(),
  notes: z.record(z.string(), z.string()).optional(),
  paxGuests: z
    .array(
      z.object({
        guestId: z.string().uuid().nullable().optional(),
        firstName: z.string().nullable().optional(),
        lastName: z.string().nullable().optional(),
        middleName: z.string().nullable().optional(),
        sex: z.string().nullable().optional(),
        nationality: z.string().nullable().optional(),
        birthDate: z.string().nullable().optional(),
        age: z.number().nullable().optional(),
        idCardNo: z.string().nullable().optional(),
        passportNo: z.string().nullable().optional(),
        isPrimary: z.boolean().optional(),
        ownsFolio: z.boolean().optional(),
        medicalPackageCode: z.string().nullable().optional(),
      }),
    )
    .optional(),
});


@Controller()
@UseGuards(HotelStaffGuard)
export class ReservationsController {
  @Get("api/reservations")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.RESERVATIONS_READ);
    const url = requestUrl;
    const statusRaw = url.searchParams.get('status');
    const statuses = (statusRaw ?? '')
      .split(',')
      .map((value) => value.trim())
      .filter((value): value is ReservationStatus =>
        ['OPTION', 'CONFIRMED', 'IN_HOUSE', 'CHECKED_OUT', 'CANCELLED', 'NO_SHOW'].includes(value),
      );
    const guestId = url.searchParams.get('guestId') ?? undefined;
    const transferPicker = url.searchParams.get('transferPicker') === '1';
    const q = url.searchParams.get('q')?.trim() || undefined;
    const includeParty = url.searchParams.get('includeParty') === '1' || transferPicker;
    const reservations = await listReservations(
      statuses.length === 0 ? undefined : statuses.length === 1 ? statuses[0] : statuses,
      guestId,
      { includeParty, transferPicker, q },
    );
    return serialize(reservations);
  
    });
    }

  @Post("api/reservations")
  @HttpCode(201)
  post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.RESERVATIONS_WRITE);
    const body = createSchema.parse(httpReq.body);
    const reservation = await createReservation({
      ...body,
      restrictionOverride: resolveRestrictionOverride(session, body.restrictionOverride),
      audit: { userId: session?.sub, request: { headers: { get: (name: string) => nestHeader(httpReq, name) } } },
    });
    const operationalGaps = await collectStayOperationalGaps(reservation.id);
    return serialize({ ...reservation, operationalGaps });
  
    });
    }
}
