import { Controller, HttpCode, Get, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { assertAnyPermission, assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { requireHotelModule } from '@/lib/hotel-module-gate';
import {
  applyTransferDecisions,
  proposeTransferShiftsForStay,
  listOpenTransfersForStay,
} from '@/lib/services/stay-mobility-sync.service';
import { prisma } from '@/lib/prisma';
import { hotelDateKey } from '@/lib/hotel-calendar';
import { loadClinicProgramCodes } from '@/lib/integration/clinic-program-codes';
const decisionSchema = z.object({
  orderId: z.string().uuid(),
  action: z.enum(['SHIFT', 'KEEP', 'CANCEL', 'LEAVE']),
  pickupAt: z.string().datetime().optional(),
});

const applySchema = z.object({
  reservationId: z.string().uuid(),
  decisions: z.array(decisionSchema).min(1),
});

const previewSchema = z.object({
  reservationId: z.string().uuid(),
  checkInDate: z.string().datetime().optional(),
  checkOutDate: z.string().datetime().optional(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class StayMobilityRoutesController {
  @Get("api/transfers/stay-open")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

          // Card chips: FO with reservations.read must see open mobility without transfers.write.
          assertAnyPermission(session, [
            PERMISSIONS.RESERVATIONS_READ,
            PERMISSIONS.TRANSFERS_WRITE,
          ]);
          await requireHotelModule('hotel_transfers', session.organizationId);
          const reservationId = String(
            (httpReq.query as { reservationId?: string }).reservationId ?? '',
          );
          if (!reservationId) {
            throw Object.assign(new Error('reservationId required'), { status: 400 });
          }
          const [transfers, tours] = await Promise.all([
            listOpenTransfersForStay(reservationId),
            prisma.tourBooking.findMany({
              where: {
                reservationId,
                status: { in: ['RESERVED', 'CHARGED', 'PAID', 'ON_CITY_LEDGER'] },
              },
              include: {
                departure: { select: { id: true, date: true, agenda: true, status: true } },
              },
              orderBy: { createdAt: 'asc' },
            }),
          ]);
          return serialize({
              transfers,
              tours: tours.map((b) => ({
                id: b.id,
                status: b.status,
                departureId: b.departure.id,
                date: hotelDateKey(b.departure.date),
                agenda: b.departure.agenda,
                departureStatus: b.departure.status,
              })),
            });
    });
  }

  @Post("api/transfers/stay-preview")
  @HttpCode(200)
  post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

          assertPermission(session, PERMISSIONS.TRANSFERS_WRITE);
          await requireHotelModule('hotel_transfers', session.organizationId);
          const body = previewSchema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body) ?? {});
          const stay = await prisma.reservation.findUnique({
            where: { id: body.reservationId },
            select: { checkInDate: true, checkOutDate: true },
          });
          if (!stay) throw Object.assign(new Error('Reservation not found'), { status: 404 });
          const checkInDate = body.checkInDate ? new Date(body.checkInDate) : stay.checkInDate;
          const checkOutDate = body.checkOutDate ? new Date(body.checkOutDate) : stay.checkOutDate;
          const transfers = await proposeTransferShiftsForStay(body.reservationId, {
            checkInDate,
            checkOutDate,
          });
          return serialize({
              transfers: transfers.map((t) => ({
                ...t,
                pickupAt: t.pickupAt.toISOString(),
                proposedPickupAt: t.proposedPickupAt.toISOString(),
              })),
            });
    });
  }

  @Post("api/transfers/stay-apply")
  @HttpCode(200)
  post_2(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

          assertPermission(session, PERMISSIONS.TRANSFERS_WRITE);
          await requireHotelModule('hotel_transfers', session.organizationId);
          const body = applySchema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body) ?? {});
          const results = await applyTransferDecisions(body.reservationId, body.decisions);
          return serialize({ results });
    });
  }

  @Get("api/clinic-program-codes")
  @HttpCode(200)
  get_3(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

          assertAnyPermission(session, [PERMISSIONS.RESERVATIONS_READ, PERMISSIONS.RESERVATIONS_WRITE]);
          const codes = await loadClinicProgramCodes();
          return { codes: codes ? [...codes] : [] };
    });
  }
}
