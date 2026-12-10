import { Controller, Get, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { createSalesContract, listSalesContracts } from '@/lib/services/sales-contract.service';
import { assertMasterDataWrite } from '@/lib/auth/master-data-guard';
import { assertAnyPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { requireHotelModule } from '@/lib/hotel-module-gate';

const createSchema = z.object({
  code: z.string().min(1).max(32),
  name: z.string().min(1),
  counterpartyType: z.enum(['AGENCY', 'CORPORATE']),
  agencyId: z.string().uuid().optional(),
  companyId: z.string().uuid().optional(),
  companyGuestId: z.string().uuid().optional(),
  validFrom: z.coerce.date(),
  validTo: z.coerce.date().optional(),
  status: z.enum(['DRAFT', 'ACTIVE', 'EXPIRED', 'CANCELLED']).optional(),
  ratePlanId: z.string().uuid(),
  minStay: z.number().int().positive().optional(),
  cta: z.boolean().optional(),
  ctd: z.boolean().optional(),
  commissionPercent: z.number().min(0).max(100).optional(),
  commissionBasis: z.enum(['GROSS', 'NET']).optional(),
  depositRequired: z.boolean().optional(),
  depositAmount: z.number().nonnegative().optional(),
  notes: z.string().optional(),
  externalRef: z.string().optional(),
});


@Controller()
@UseGuards(HotelStaffGuard)
export class AdminContractsController {
  @Get("api/admin/contracts")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");
    return withHotelTenant(session, async () => {

  
    assertAnyPermission(session, [
      PERMISSIONS.CONTRACTS_ADMIN,
      PERMISSIONS.CONTRACTS_READ,
    ]);
    await requireHotelModule('hotel_distribution', session.organizationId);
    const url = requestUrl;
    const status = url.searchParams.get('status') as
      | 'DRAFT'
      | 'ACTIVE'
      | 'EXPIRED'
      | 'CANCELLED'
      | null;
    const agencyId = url.searchParams.get('agencyId') ?? undefined;
    const companyId = url.searchParams.get('companyId') ?? undefined;
    return serialize(
        await listSalesContracts({
          status: status ?? undefined,
          agencyId,
          companyId,
        }),
      );
  
    });
    }

  @Post("api/admin/contracts")
  @HttpCode(201)
  post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertMasterDataWrite(session, PERMISSIONS.CONTRACTS_ADMIN);
    await requireHotelModule('hotel_distribution', session.organizationId);
    const body = createSchema.parse(httpReq.body);
    const created = await createSalesContract(body);
    return serialize(created);
  
    });
    }
}
