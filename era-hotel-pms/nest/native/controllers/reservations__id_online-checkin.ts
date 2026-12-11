import { Controller, Get, HttpCode, Param, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import type { SatelliteStaffSessionPayload } from '@era/satellite-kit';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { assertPermission } from '@/lib/auth/require';
import {
  issueReservationOnlineCheckInLink,
  readReservationOnlineCheckIn,
} from '@/lib/compliance/online-checkin.prisma';
import { getHotelPolicy } from '@/lib/services/hotel-policy.service';
import { recordHotelAudit } from '@/lib/satellite-audit';
import { Staff } from '../decorators/staff-session.decorator';
import { HotelStaffGuard } from '../guards/staff.guard';
import { withHotelTenant } from '../tenant';
import { nestHeader } from '../../bridge';

@Controller()
@UseGuards(HotelStaffGuard)
export class ReservationsIdOnlineCheckinController {
  @Get('api/reservations/:id/online-checkin')
  @HttpCode(200)
  getStatus(@Param('id') id: string, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
      assertPermission(session, PERMISSIONS.RESERVATIONS_READ);
      const policy = await getHotelPolicy();
      return readReservationOnlineCheckIn(id, policy.onlineCheckInEnabled);
    });
  }

  @Post('api/reservations/:id/online-checkin/link')
  @HttpCode(200)
  postLink(
    @Param('id') id: string,
    @Req() httpReq: Request,
    @Staff() session: SatelliteStaffSessionPayload,
  ) {
    return withHotelTenant(session, async () => {
      assertPermission(session, PERMISSIONS.RESERVATIONS_WRITE);
      const policy = await getHotelPolicy();
      const result = await issueReservationOnlineCheckInLink({
        reservationId: id,
        organizationId: session.organizationId,
        enabled: policy.onlineCheckInEnabled,
      });
      await recordHotelAudit(
        {
          userId: session.sub,
          request: { headers: { get: (name: string) => nestHeader(httpReq, name) } },
        },
        'OnlineCheckInInvite',
        id,
        'ISSUE',
        { phase: result.phase, expiresAt: result.expiresAt },
      );
      return result;
    });
  }
}
