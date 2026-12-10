import { Controller, HttpCode, Get, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { nestHeader } from "../../bridge";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { settleFolio, getFolioSettlementPreview } from '@/lib/services/folio-settlement.service';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
const lineSchema = z.object({
  method: z.enum([
    'CASH',
    'CARD',
    'COMPANY_ACCOUNT',
    'LOYALTY_POINTS',
    'DEPOSIT',
    'BANK_TRANSFER',
  ]),
  amount: z.number().positive(),
  registerRef: z.string().optional(),
  bankReference: z.string().max(120).optional(),
  bankTerminalId: z.string().min(1).max(64).optional(),
  loyaltyCustomerRef: z.string().optional(),
  authorizationId: z.string().uuid().optional(),
});

const settleSchema = z.object({
  folioId: z.string().uuid(),
  lines: z.array(lineSchema).min(1),
  discountAmount: z.number().positive().optional(),
  discountDescription: z.string().max(200).optional(),
  applyDeposits: z.boolean().optional(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class FoliosSettleController {
  @Get("api/folios/settle")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");


  
    assertPermission(session, PERMISSIONS.FOLIO_READ);
    const folioId = requestUrl.searchParams.get('folioId');
    if (!folioId) throw new Error('folioId required');
    return serialize(await getFolioSettlementPreview(folioId));
    });
  }

  @Post("api/folios/settle")
  @HttpCode(201)
  post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.FOLIO_PAYMENT);
    const body = settleSchema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    return serialize(await settleFolio({ ...body, createdByUserId: session?.sub, auditRequest: { headers: { get: (name: string) => nestHeader(httpReq, name) } } }));
    });
  }
}
