import { BadRequestException, Controller, HttpCode, Get, NotFoundException, Patch, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { nestHeader } from "../../bridge";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { reservationPaymentMethodSchema } from '@/lib/reservation-full-patch.schema';
import { addStayToBooking, listBookingStays, updateBookingEnvelope } from '@/lib/services/booking-stays.service';
import {
  applyGroupDates,
  cancelGroupReservations,
  previewGroupDates,
  updateGroupSharedMetadata,
} from '@/lib/services/group-reservation-ops.service';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
type Ctx = { params: Promise<{ id: string }> };

const patchSchema = z.object({
  name: z.string().nullable().optional(),
  agencyId: z.string().uuid().nullable().optional(),
  companyId: z.string().uuid().nullable().optional(),
  bookerGuestId: z.string().uuid().nullable().optional(),
  booker: z.string().max(120).nullable().optional(),
  folioMode: z.enum(['INDIVIDUAL', 'MASTER', 'SPLIT']).optional(),
  allotmentBlockId: z.string().uuid().nullable().optional(),
  checkInDate: z.coerce.date().nullable().optional(),
  checkOutDate: z.coerce.date().nullable().optional(),
  notes: z.string().nullable().optional(),
});

const datesSchema = z.object({
  checkInDate: z.coerce.date().optional(),
  checkOutDate: z.coerce.date().optional(),
  reservationIds: z.array(z.string().uuid()).optional(),
});

const cancelSchema = z.object({
  reason: z.string().trim().max(500).optional(),
  reservationIds: z.array(z.string().uuid()).optional(),
});

function groupIdParam(params: Request['params']): string {
  const id = params.id;
  return Array.isArray(id) ? id[0] ?? '' : id;
}

function rejectGroupError(err: unknown): never {
  const message = err instanceof Error ? err.message : 'FAILED';
  if (message === 'GROUP_NOT_FOUND') throw new NotFoundException({ error: message });
  throw new BadRequestException({ error: message });
}

const addStaySchema = z.object({
  roomTypeId: z.string().uuid(),
  guestId: z.string().uuid(),
  ratePlanId: z.string().uuid(),
  mealPlanId: z.string().uuid().optional(),
  checkInDate: z.coerce.date(),
  checkOutDate: z.coerce.date(),
  paymentMethod: reservationPaymentMethodSchema,
  agencyId: z.string().uuid().optional(),
  companyId: z.string().uuid().optional(),
  salesContractId: z.string().uuid().optional(),
  sourceId: z.string().uuid().optional(),
  adults: z.number().int().positive().optional(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class ReservationGroupsIdController {
  @Get("api/reservation-groups/:id")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.RESERVATIONS_READ);
    const { id } = httpReq.params;
    return serialize(await listBookingStays(id));
    });
  }

  @Patch("api/reservation-groups/:id")
  @HttpCode(200)
  patch_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.RESERVATIONS_WRITE);
    const id = groupIdParam(httpReq.params);
    const body = patchSchema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    try {
      const saved = await updateGroupSharedMetadata(id, {
        name: body.name,
        notes: body.notes,
        agencyId: body.agencyId,
        companyId: body.companyId,
        bookerGuestId: body.bookerGuestId,
        booker: body.booker,
      });
      if (
        body.folioMode !== undefined ||
        body.allotmentBlockId !== undefined ||
        body.checkInDate !== undefined ||
        body.checkOutDate !== undefined
      ) {
        await updateBookingEnvelope(id, {
          folioMode: body.folioMode,
          allotmentBlockId: body.allotmentBlockId,
          checkInDate: body.checkInDate,
          checkOutDate: body.checkOutDate,
        });
      }
      return serialize(saved);
    } catch (err) {
      rejectGroupError(err);
    }
    });
  }

  @Post("api/reservation-groups/:id")
  @HttpCode(201)
  post_2(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.RESERVATIONS_WRITE);
    const { id } = httpReq.params;
    const body = addStaySchema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    const stay = await addStayToBooking({
      groupId: id,
      ...body,
      paymentMethod: body.paymentMethod ?? null,
      audit: { userId: session?.sub, request: { headers: { get: (name: string) => nestHeader(httpReq, name) } } },
    });
    return serialize(stay);
    });
  }

  @Post("api/reservation-groups/:id/dates/preview")
  @HttpCode(200)
  post_dates_preview(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
      assertPermission(session, PERMISSIONS.RESERVATIONS_READ);
      const id = groupIdParam(httpReq.params);
      const body = datesSchema.parse(httpReq.body == null || httpReq.body === '' ? {} : httpReq.body);
      try {
        return serialize(await previewGroupDates(id, body));
      } catch (err) {
        rejectGroupError(err);
      }
    });
  }

  @Post("api/reservation-groups/:id/dates")
  @HttpCode(200)
  post_dates(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
      assertPermission(session, PERMISSIONS.RESERVATIONS_WRITE);
      const id = groupIdParam(httpReq.params);
      const body = datesSchema.parse(httpReq.body == null || httpReq.body === '' ? {} : httpReq.body);
      try {
        return serialize(await applyGroupDates(id, body, {
          userId: session?.sub,
          request: { headers: { get: (name: string) => nestHeader(httpReq, name) } },
        }));
      } catch (err) {
        rejectGroupError(err);
      }
    });
  }

  @Post("api/reservation-groups/:id/cancel")
  @HttpCode(200)
  post_cancel(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
      assertPermission(session, PERMISSIONS.RESERVATIONS_CANCEL);
      const id = groupIdParam(httpReq.params);
      const body = cancelSchema.parse(httpReq.body == null || httpReq.body === '' ? {} : httpReq.body);
      try {
        return serialize(await cancelGroupReservations(id, body.reason, {
          userId: session?.sub,
          request: { headers: { get: (name: string) => nestHeader(httpReq, name) } },
        }, body.reservationIds));
      } catch (err) {
        rejectGroupError(err);
      }
    });
  }
}
