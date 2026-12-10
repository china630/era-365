import { Controller, Get, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { nestHeader } from "../../bridge";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { assertMasterDataRead, assertMasterDataWrite } from '@/lib/auth/master-data-guard';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { addPricingComponentVersion, getPricingComponent } from '@/lib/services/pricing-components.service';
import { recordHotelAudit } from '@/lib/satellite-audit';

const bodySchema = z.object({
  sellAmount: z.number().nonnegative().nullable().optional(),
  cogsAmount: z.number().nonnegative().nullable().optional(),
  effectiveFrom: z.string().min(8),
  note: z.string().max(500).nullable().optional(),
});


@Controller()
@UseGuards(HotelStaffGuard)
export class AdminPricingComponentsCodeVersionsController {
  @Get("api/admin/pricing-components/:code/versions")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertMasterDataRead(session, PERMISSIONS.PRICING_ADMIN);
    const { code } = httpReq.params;
    return serialize(await getPricingComponent(code));
  
    });
    }

  @Post("api/admin/pricing-components/:code/versions")
  @HttpCode(201)
  post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertMasterDataWrite(session, PERMISSIONS.PRICING_ADMIN);
    const { code } = httpReq.params;
    const body = bodySchema.parse(httpReq.body);
    if (body.sellAmount == null && body.cogsAmount == null) {
      throw new Error('Provide sellAmount and/or cogsAmount');
    }
    if (!session) throw new Error('Unauthorized');
    const version = await addPricingComponentVersion({
      code,
      sellAmount: body.sellAmount,
      cogsAmount: body.cogsAmount,
      effectiveFrom: new Date(body.effectiveFrom),
      note: body.note,
      createdById: session.sub,
    });
    await recordHotelAudit(
      { userId: session.sub, request: { headers: { get: (name: string) => nestHeader(httpReq, name) } } },
      'PricingComponent',
      code,
      'VERSION_CREATE',
      version as unknown as Record<string, unknown>,
    );
    return serialize(version);
  
    });
    }
}
