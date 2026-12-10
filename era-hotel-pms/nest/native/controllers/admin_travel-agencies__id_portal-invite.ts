import { Controller, HttpCode, HttpException, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { getSecret } from '@era/satellite-kit/secrets';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { requireHotelModule } from '@/lib/hotel-module-gate';
import { findAgencyById } from '@/lib/services/agency-portal.service';

const inviteSchema = z.object({
  email: z.string().email(),
  fullName: z.string().optional(),
  password: z.string().min(8).optional(),
});

/**
 * SatAdmin invites agency portal user — requires VÖEN on agency + hotel_agency_portal module.
 */


@Controller()
@UseGuards(HotelStaffGuard)
export class AdminTravelAgenciesIdPortalInviteController {
  @Post("api/admin/travel-agencies/:id/portal-invite")
  @HttpCode(200)
  post_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.PARTIES_MANAGE);
    await requireHotelModule('hotel_agency_portal', session.organizationId);
    await requireHotelModule('hotel_distribution', session.organizationId);

    const { id } = httpReq.params;
    const agency = await findAgencyById(id);
    if (!agency) throw new HttpException({ error: 'Agency not found' }, 404);
    const voen = (agency.voen ?? '').replace(/\D/g, '');
    if (voen.length !== 10) {
      throw new HttpException({ error: 'Agency VÖEN (10 digits) is required for portal invite' }, 400);
    }

    const body = inviteSchema.parse(httpReq.body);
    const orch =
      process.env.CONTROL_PLANE_URL?.replace(/\/$/, '') ||
      process.env.ORCHESTRATOR_URL?.replace(/\/$/, '');
    let token = '';
    try {
      token = getSecret('SATELLITE_EVENT_SERVICE_TOKEN').trim();
    } catch {
      token = '';
    }
    if (!orch || !token) {
      throw new HttpException({ error: 'Orchestrator URL / service token not configured' }, 503);
    }

    const res = await fetch(`${orch}/agency-portal/invite`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        organizationId: session.organizationId,
        email: body.email,
        fullName: body.fullName,
        password: body.password,
        agencyVoen: voen,
        localAgencyId: agency.id,
        localAgencyCode: agency.code,
      }),
    });
    const text = await res.text();
    if (!res.ok) {
      throw new HttpException({ error: text || 'Invite failed' }, res.status);
    }
    return JSON.parse(text);
  
    });
    }
}
