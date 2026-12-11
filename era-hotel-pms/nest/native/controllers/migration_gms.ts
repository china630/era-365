import { Body, Controller, Get, HttpCode, Param, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import type { SatelliteStaffSessionPayload } from '@era/satellite-kit';
import { z } from 'zod';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { assertPermission } from '@/lib/auth/require';
import { hotelGmsDeps } from '@/lib/compliance/gms-otp.prisma';
import {
  confirmGmsOtp,
  pollGmsRegistration,
  readGmsSession,
  requestGmsOtp,
  resendGmsRegistration,
  submitGmsRegistration,
} from '@/lib/compliance/gms-otp';
import { requireHotelModule } from '@/lib/hotel-module-gate';
import { recordHotelAudit } from '@/lib/satellite-audit';
import { Staff } from '../decorators/staff-session.decorator';
import { HotelStaffGuard } from '../guards/staff.guard';
import { withHotelTenant } from '../tenant';
import { nestHeader } from '../../bridge';

const requestSchema = z.object({
  email: z.string().min(3).max(200),
});

const confirmSchema = z.object({
  challengeId: z.string().min(8).max(80),
  code: z.string().min(4).max(12),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class MigrationGmsController {
  @Post('api/migration/gms/otp/request')
  @HttpCode(200)
  postRequest(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
      await requireHotelModule('hotel_migration_pro', session.organizationId);
      assertPermission(session, PERMISSIONS.MIGRATION_REG_WRITE);
      const body = requestSchema.parse(httpReq.body);
      const result = await requestGmsOtp(hotelGmsDeps(), {
        organizationId: session.organizationId,
        email: body.email,
      });
      await recordHotelAudit(
        {
          userId: session.sub,
          request: { headers: { get: (name: string) => nestHeader(httpReq, name) } },
        },
        'GmsOtpChallenge',
        result.challengeId,
        'REQUEST',
        { emailMasked: result.emailMasked },
      );
      return result;
    });
  }

  @Post('api/migration/gms/otp/confirm')
  @HttpCode(200)
  postConfirm(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
      await requireHotelModule('hotel_migration_pro', session.organizationId);
      assertPermission(session, PERMISSIONS.MIGRATION_REG_WRITE);
      const body = confirmSchema.parse(httpReq.body);
      const result = await confirmGmsOtp(hotelGmsDeps(), {
        organizationId: session.organizationId,
        challengeId: body.challengeId,
        code: body.code,
      });
      await recordHotelAudit(
        {
          userId: session.sub,
          request: { headers: { get: (name: string) => nestHeader(httpReq, name) } },
        },
        'GmsPortalSession',
        session.organizationId,
        'CONFIRM',
        { active: result.active, expiresAt: result.expiresAt },
      );
      return result;
    });
  }

  @Get('api/migration/gms/session')
  @HttpCode(200)
  getSession(@Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
      await requireHotelModule('hotel_migration_pro', session.organizationId);
      assertPermission(session, PERMISSIONS.MIGRATION_REG_READ);
      return readGmsSession(hotelGmsDeps(), session.organizationId);
    });
  }

  @Post('api/migration/:id/gms/submit')
  @HttpCode(200)
  postSubmit(
    @Param('id') id: string,
    @Req() httpReq: Request,
    @Staff() session: SatelliteStaffSessionPayload,
  ) {
    return withHotelTenant(session, async () => {
      await requireHotelModule('hotel_migration_pro', session.organizationId);
      assertPermission(session, PERMISSIONS.MIGRATION_REG_WRITE);
      const result = await submitGmsRegistration(hotelGmsDeps(), {
        organizationId: session.organizationId,
        registrationId: id,
      });
      await recordHotelAudit(
        {
          userId: session.sub,
          request: { headers: { get: (name: string) => nestHeader(httpReq, name) } },
        },
        'MigrationRegistration',
        id,
        'GMS_SUBMIT',
        { phase: result.phase },
      );
      return result;
    });
  }

  @Get('api/migration/:id/gms/status')
  @HttpCode(200)
  getStatus(@Param('id') id: string, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
      await requireHotelModule('hotel_migration_pro', session.organizationId);
      assertPermission(session, PERMISSIONS.MIGRATION_REG_READ);
      return pollGmsRegistration(hotelGmsDeps(), {
        organizationId: session.organizationId,
        registrationId: id,
      });
    });
  }

  @Post('api/migration/:id/gms/resend')
  @HttpCode(200)
  postResend(
    @Param('id') id: string,
    @Req() httpReq: Request,
    @Staff() session: SatelliteStaffSessionPayload,
  ) {
    return withHotelTenant(session, async () => {
      await requireHotelModule('hotel_migration_pro', session.organizationId);
      assertPermission(session, PERMISSIONS.MIGRATION_REG_WRITE);
      const result = await resendGmsRegistration(hotelGmsDeps(), {
        organizationId: session.organizationId,
        registrationId: id,
      });
      await recordHotelAudit(
        {
          userId: session.sub,
          request: { headers: { get: (name: string) => nestHeader(httpReq, name) } },
        },
        'MigrationRegistration',
        id,
        'GMS_RESEND',
        { phase: result.phase },
      );
      return result;
    });
  }
}
