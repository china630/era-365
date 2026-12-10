import { Controller, Get, HttpCode, Patch, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { getSalesContract, updateSalesContract, getContractUtilization } from '@/lib/services/sales-contract.service';
import { assertMasterDataRead, assertMasterDataWrite } from '@/lib/auth/master-data-guard';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { requireHotelModule } from '@/lib/hotel-module-gate';

const updateSchema = z.object({
  name: z.string().min(1).optional(),
  counterpartyType: z.enum(['AGENCY', 'CORPORATE']).optional(),
  agencyId: z.string().uuid().nullable().optional(),
  companyId: z.string().uuid().nullable().optional(),
  /** Legacy merge FK only — not a substitute for companyId. */
  companyGuestId: z.string().uuid().nullable().optional(),
  validFrom: z.coerce.date().optional(),
  validTo: z.coerce.date().nullable().optional(),
  status: z.enum(['DRAFT', 'ACTIVE', 'EXPIRED', 'CANCELLED']).optional(),
  ratePlanId: z.string().uuid().optional(),
  minStay: z.number().int().positive().nullable().optional(),
  cta: z.boolean().optional(),
  ctd: z.boolean().optional(),
  commissionPercent: z.number().min(0).max(100).nullable().optional(),
  commissionBasis: z.enum(['GROSS', 'NET']).optional(),
  depositRequired: z.boolean().optional(),
  depositAmount: z.number().nonnegative().nullable().optional(),
  notes: z.string().nullable().optional(),
  externalRef: z.string().nullable().optional(),
});


@Controller()
@UseGuards(HotelStaffGuard)
export class AdminContractsIdController {
  @Get("api/admin/contracts/:id")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertMasterDataRead(session, PERMISSIONS.CONTRACTS_ADMIN);
    await requireHotelModule('hotel_distribution', session.organizationId);
    const { id } = httpReq.params;
    const url = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");
    if (url.searchParams.get('utilization') === '1') {
      return serialize(await getContractUtilization(id));
    }
    return serialize(await getSalesContract(id));
  
    });
    }

  @Patch("api/admin/contracts/:id")
  @HttpCode(200)
  patch_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertMasterDataWrite(session, PERMISSIONS.CONTRACTS_ADMIN);
    await requireHotelModule('hotel_distribution', session.organizationId);
    const { id } = httpReq.params;
    const body = updateSchema.parse(httpReq.body);
    const updated = await updateSalesContract(id, body);
    return serialize(updated);
  
    });
    }
}
