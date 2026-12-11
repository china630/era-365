import { Controller, Get, HttpCode, HttpException, Patch, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { getAllotmentBlock, getAllotmentBlockPickup, updateAllotmentBlock } from '@/lib/services/allotment-block.service';
import { assertMasterDataRead, assertMasterDataWrite } from '@/lib/auth/master-data-guard';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { requireHotelModule } from '@/lib/hotel-module-gate';

const lineSchema = z.object({
  roomTypeId: z.string().uuid(),
  quantity: z.number().int().positive(),
  ratePlanId: z.string().uuid().optional().nullable(),
});

const patchSchema = z.object({
  name: z.string().optional(),
  status: z.enum(['TENTATIVE', 'DEFINITE', 'CANCELLED', 'RELEASED']).optional(),
  agencyId: z.string().uuid().nullable().optional(),
  salesContractId: z.string().uuid().nullable().optional(),
  validFrom: z.coerce.date().optional(),
  validTo: z.coerce.date().optional(),
  cutoffDate: z.coerce.date().nullable().optional(),
  notes: z.string().nullable().optional(),
  lines: z.array(lineSchema).min(1).optional(),
});

type Ctx = { params: Promise<{ id: string }> };


@Controller()
@UseGuards(HotelStaffGuard)
export class AdminAllotmentBlocksIdController {
  @Get("api/admin/allotment-blocks/:id")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");
    return withHotelTenant(session, async () => {

  
    assertMasterDataRead(session, PERMISSIONS.ALLOTMENT_ADMIN);
    await requireHotelModule('hotel_distribution', session.organizationId);
    const { id } = httpReq.params;
    const url = requestUrl;
    if (url.searchParams.get('pickup') === '1') {
      const pickup = await getAllotmentBlockPickup(id);
      if (!pickup) throw new HttpException({ error: 'Not found' }, 404);
      return serialize(pickup);
    }
    const row = await getAllotmentBlock(id);
    if (!row) throw new HttpException({ error: 'Not found' }, 404);
    return serialize(row);
  
    });
    }

  @Patch("api/admin/allotment-blocks/:id")
  @HttpCode(200)
  patch_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertMasterDataWrite(session, PERMISSIONS.ALLOTMENT_ADMIN);
    await requireHotelModule('hotel_distribution', session.organizationId);
    const { id } = httpReq.params;
    const body = patchSchema.parse(httpReq.body);
    const row = await updateAllotmentBlock(id, body);
    return serialize(row);
  
    });
    }
}
