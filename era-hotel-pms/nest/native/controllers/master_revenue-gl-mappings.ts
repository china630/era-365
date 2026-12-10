import { Controller, HttpCode, Get, Put, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { REVENUE_CODE_ROLES } from '@/lib/revenue-code-match';
import { listRevenueGlMappings, setRevenueCodeRole, upsertRevenueGlMapping } from '@/lib/services/revenue-gl-mapping.service';
import { assertMasterDataRead, assertMasterDataWrite } from '@/lib/auth/master-data-guard';
import { PERMISSIONS } from '@/lib/auth/permissions';
const upsertSchema = z
  .object({
    revenueCodeId: z.string().uuid(),
    glAccountCode: z.string().min(1).max(20).optional(),
    systemRole: z.enum(REVENUE_CODE_ROLES).nullable().optional(),
  })
  .refine((b) => b.glAccountCode !== undefined || b.systemRole !== undefined, {
    message: 'glAccountCode or systemRole is required',
  });

@Controller()
@UseGuards(HotelStaffGuard)
export class MasterRevenueGlMappingsController {
  @Get("api/master/revenue-gl-mappings")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertMasterDataRead(session, PERMISSIONS.REVENUE_ADMIN);
    return serialize(await listRevenueGlMappings());
    });
  }

  @Put("api/master/revenue-gl-mappings")
  @HttpCode(200)
  put_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertMasterDataWrite(session, PERMISSIONS.REVENUE_ADMIN);
    const body = upsertSchema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    if (body.systemRole !== undefined) {
      await setRevenueCodeRole(body.revenueCodeId, body.systemRole);
    }
    const updated =
      body.glAccountCode !== undefined
        ? await upsertRevenueGlMapping(body.revenueCodeId, body.glAccountCode)
        : null;
    return serialize(updated ?? { revenueCodeId: body.revenueCodeId });
    });
  }
}
