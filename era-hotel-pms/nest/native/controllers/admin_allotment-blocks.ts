import { Controller, Get, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { createAllotmentBlock, listAllotmentBlocks } from '@/lib/services/allotment-block.service';
import { assertMasterDataRead, assertMasterDataWrite } from '@/lib/auth/master-data-guard';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { requireHotelModule } from '@/lib/hotel-module-gate';

const lineSchema = z.object({
  roomTypeId: z.string().uuid(),
  quantity: z.number().int().positive(),
  ratePlanId: z.string().uuid().optional().nullable(),
});

const createSchema = z.object({
  code: z.string().min(1).max(32),
  name: z.string().optional(),
  status: z.enum(['TENTATIVE', 'DEFINITE', 'CANCELLED', 'RELEASED']).optional(),
  agencyId: z.string().uuid().optional(),
  salesContractId: z.string().uuid().optional(),
  validFrom: z.coerce.date(),
  validTo: z.coerce.date(),
  cutoffDate: z.coerce.date().optional().nullable(),
  notes: z.string().optional(),
  lines: z.array(lineSchema).min(1),
});


@Controller()
@UseGuards(HotelStaffGuard)
export class AdminAllotmentBlocksController {
  @Get("api/admin/allotment-blocks")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");
    return withHotelTenant(session, async () => {

  
    assertMasterDataRead(session, PERMISSIONS.ALLOTMENT_ADMIN);
    await requireHotelModule('hotel_distribution', session.organizationId);
    const url = requestUrl;
    const status = url.searchParams.get('status') as
      | 'TENTATIVE'
      | 'DEFINITE'
      | 'CANCELLED'
      | 'RELEASED'
      | null;
    const agencyId = url.searchParams.get('agencyId') ?? undefined;
    return serialize(
        await listAllotmentBlocks({
          status: status ?? undefined,
          agencyId,
        }),
      );
  
    });
    }

  @Post("api/admin/allotment-blocks")
  @HttpCode(201)
  post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertMasterDataWrite(session, PERMISSIONS.ALLOTMENT_ADMIN);
    await requireHotelModule('hotel_distribution', session.organizationId);
    const body = createSchema.parse(httpReq.body);
    const row = await createAllotmentBlock(body);
    return serialize(row);
  
    });
    }
}
