import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { z } from 'zod';
import { readCheckInToken } from '@/lib/compliance/online-checkin';
import {
  onlineCheckInKeyMaterial,
  readPublicOnlineCheckIn,
  submitPublicOnlineCheckIn,
} from '@/lib/compliance/online-checkin.prisma';
import { getHotelPolicy } from '@/lib/services/hotel-policy.service';
import { runWithHotelTenant } from '../../bridge';

const submitSchema = z.object({
  documentType: z.string().min(2).max(16),
  documentNumber: z.string().min(4).max(32),
  birthDate: z.string().min(10).max(10),
  citizenship: z.string().min(2).max(3),
  arrivalTime: z.string().min(5).max(5),
  rulesAccepted: z.boolean(),
  documentMeta: z
    .object({
      fileName: z.string().max(120),
      mimeType: z.string().max(80),
      byteLength: z.number().int().nonnegative(),
    })
    .strict()
    .optional(),
});

function tenantFromToken(token: string): string {
  const parsed = readCheckInToken(token, onlineCheckInKeyMaterial(), Date.now());
  if (!parsed) {
    const err = new Error('Check-in link was not found');
    (err as Error & { status: number; code: string }).status = 404;
    (err as Error & { status: number; code: string }).code = 'ONLINE_CHECKIN_NOT_FOUND';
    throw err;
  }
  return parsed.organizationId;
}

@Controller()
export class PublicOnlineCheckinController {
  @Get('api/public/online-checkin/:token')
  @HttpCode(200)
  getForm(@Param('token') token: string) {
    const organizationId = tenantFromToken(token);
    return runWithHotelTenant({ organizationId }, async () => {
      const policy = await getHotelPolicy();
      return readPublicOnlineCheckIn({
        token,
        enabled: policy.onlineCheckInEnabled,
      });
    });
  }

  @Post('api/public/online-checkin/:token')
  @HttpCode(200)
  postForm(@Param('token') token: string, @Body() body: unknown) {
    const organizationId = tenantFromToken(token);
    return runWithHotelTenant({ organizationId }, async () => {
      const policy = await getHotelPolicy();
      const parsed = submitSchema.parse(body);
      return submitPublicOnlineCheckIn({
        token,
        enabled: policy.onlineCheckInEnabled,
        body: parsed,
      });
    });
  }
}
