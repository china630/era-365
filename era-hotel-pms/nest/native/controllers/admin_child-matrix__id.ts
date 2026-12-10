import { Controller, Delete, HttpCode, Patch, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { deleteChildPricingRow, updateChildPricingRow } from '@/lib/services/wave-b-master.service';

const schema = z.object({
  ageFrom: z.number().int().min(0).optional(),
  ageTo: z.number().int().min(0).optional(),
  discountPercent: z.number().min(0).max(100).optional(),
  amountOverride: z.number().min(0).nullable().optional(),
  freeCount: z.number().int().min(0).optional(),
  active: z.boolean().optional(),
});


@Controller()
@UseGuards(HotelStaffGuard)
export class AdminChildMatrixIdController {
  @Patch("api/admin/child-matrix/:id")
  @HttpCode(200)
  patch_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.CHILD_MATRIX_ADMIN);
    const { id } = httpReq.params;
    const body = schema.parse(httpReq.body);
    return serialize(await updateChildPricingRow(id, body));
  
    });
    }

  @Delete("api/admin/child-matrix/:id")
  @HttpCode(200)
  delete_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.CHILD_MATRIX_ADMIN);
    const { id } = httpReq.params;
    await deleteChildPricingRow(id);
    return { ok: true };
  
    });
    }
}
