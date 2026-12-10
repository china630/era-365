import { Controller, HttpCode, Get, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { listGroupReservationsWithBalance } from '@/lib/services/reports.service';
import { createReservationGroup } from '@/lib/services/reservation-group.service';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
const createSchema = z.object({
  code: z.string().min(1).max(32),
  name: z.string().optional(),
  agencyId: z.string().uuid().optional(),
  folioMode: z.enum(['INDIVIDUAL', 'MASTER', 'SPLIT']).optional(),
  allotmentBlockId: z.string().uuid().optional(),
  checkInDate: z.coerce.date().optional(),
  checkOutDate: z.coerce.date().optional(),
  notes: z.string().optional(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class ReservationGroupsController {
  @Get("api/reservation-groups")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.RESERVATIONS_READ);
    return serialize(await listGroupReservationsWithBalance());
    });
  }

  @Post("api/reservation-groups")
  @HttpCode(201)
  post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.RESERVATIONS_WRITE);
    const body = createSchema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    const group = await createReservationGroup({
      code: body.code,
      name: body.name,
      agencyId: body.agencyId,
      folioMode: body.folioMode,
      allotmentBlockId: body.allotmentBlockId,
      checkInDate: body.checkInDate,
      checkOutDate: body.checkOutDate,
      notes: body.notes,
    });
    return serialize(group);
    });
  }
}
