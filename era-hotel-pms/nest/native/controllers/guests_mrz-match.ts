/** Gate: permission, org setting, paid module. */
import { Controller, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { sessionHasHotelPermission } from '@/lib/auth/permission-check';
import { isPlatformSuperAdminUser } from '@/lib/auth/platform-super-admin';
import { parseMrz } from '@/lib/mrz/parse';
import { matchMrzGuest } from '@/lib/mrz/match-guest';
import { assertMrzScanAllowed, mrzAuditChanges } from '@/lib/mrz/scan-access';
import { getMrzScanSettings } from '@/lib/integration/mrz-settings';
import { isPassportScanModuleActive } from '@/lib/mrz/module-active';
import { recordHotelAudit } from '@/lib/satellite-audit';
import { nestHeader } from "../../bridge";

const schema = z.object({
  text: z.string().min(20),
  currentGuestId: z.string().nullable().optional(),
});


@Controller()
@UseGuards(HotelStaffGuard)
export class GuestsMrzMatchController {
  @Post("api/guests/mrz-match")
  @HttpCode(200)
  post_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    const body = schema.parse(httpReq.body);
    const isPlatformSuperAdmin = isPlatformSuperAdminUser({
      email: session.email ?? null,
      login: session.login,
    });
    assertMrzScanAllowed({
      isPlatformSuperAdmin,
      hasPermission: sessionHasHotelPermission(session, PERMISSIONS.GUESTS_MRZ),
      settingEnabled: (await getMrzScanSettings()).enabled,
      moduleActive: await isPassportScanModuleActive(session.organizationId),
    });
    const parsed = parseMrz(body.text);
    const match = parsed
      ? await matchMrzGuest(parsed, body.currentGuestId)
      : { kind: 'none' as const };
    const matchedGuestId =
      match.kind === 'mrz' || match.kind === 'passport' || match.kind === 'fin'
        ? match.guest.id
        : null;
    await recordHotelAudit(
      {
        userId: session.sub,
        request: { headers: { get: (name) => nestHeader(httpReq, name) } },
      },
      'MrzScan',
      body.currentGuestId || matchedGuestId || 'none',
      'MRZ_MATCH',
      mrzAuditChanges({
        currentGuestId: body.currentGuestId,
        checksOk: parsed?.checksOk ?? null,
        matchKind: match.kind,
        documentNumber: parsed?.documentNumber ?? null,
        nationality: parsed?.nationality ?? null,
        birthDate: parsed?.birthDate ?? null,
        matchedGuestId,
      }),
    );
    if (!parsed) return { parsed: null, match: { kind: 'none' } };
    return { parsed, match };
  
    });
    }
}
