import { Controller, Get, HttpCode, Patch, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { createCheckInHold, listAuthorizations, captureAuthorization, releaseAuthorization } from '@/lib/services/card-auth.service';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';

const holdSchema = z.object({ amount: z.number().positive() });


@Controller()
@UseGuards(HotelStaffGuard)
export class ReservationsIdCardAuthorizationsController {
  @Get("api/reservations/:id/card-authorizations")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.FOLIO_READ);
    const { id } = httpReq.params;
    return serialize(await listAuthorizations(id));
  
    });
    }

  @Post("api/reservations/:id/card-authorizations")
  @HttpCode(201)
  post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.FOLIO_PAYMENT);
    const { id } = httpReq.params;
    const body = holdSchema.parse(httpReq.body);
    return serialize(await createCheckInHold(id, body.amount));
  
    });
    }

  @Patch("api/reservations/:id/card-authorizations")
  @HttpCode(200)
  patch_2(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.FOLIO_PAYMENT);
    const { id } = httpReq.params;
    const body = z
      .object({
        authorizationId: z.string().uuid(),
        action: z.enum(['capture', 'release']),
        amount: z.number().positive().optional(),
      })
      .parse(httpReq.body);

    if (body.action === 'capture') {
      return serialize(await captureAuthorization(body.authorizationId, body.amount));
    }
    return serialize(await releaseAuthorization(body.authorizationId));
  
    });
    }
}
