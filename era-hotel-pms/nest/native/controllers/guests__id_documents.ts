import { Controller, Get, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { createGuestDocument, listGuestDocuments } from '@/lib/services/wave-b-master.service';

const schema = z.object({
  docType: z.string(),
  docNumber: z.string(),
  serialNo: z.string().nullable().optional(),
  issuingAuthority: z.string().nullable().optional(),
  nationality: z.string().nullable().optional(),
  issuePlace: z.string().nullable().optional(),
  isPrimary: z.boolean().optional(),
  issuedAt: z.coerce.date().optional(),
  expiresAt: z.coerce.date().optional(),
  mrzNameField: z.string().trim().nullable().optional(),
});


@Controller()
@UseGuards(HotelStaffGuard)
export class GuestsIdDocumentsController {
  @Get("api/guests/:id/documents")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.GUESTS_READ);
    const { id } = httpReq.params;
    return serialize(await listGuestDocuments(id));
  
    });
    }

  @Post("api/guests/:id/documents")
  @HttpCode(200)
  post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.GUESTS_WRITE);
    const { id } = httpReq.params;
    const body = schema.parse(httpReq.body);
    return serialize(await createGuestDocument(id, body));
  
    });
    }
}
