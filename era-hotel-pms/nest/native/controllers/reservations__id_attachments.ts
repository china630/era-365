import { Controller, Get, HttpCode, HttpException, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { createReservationAttachment, listReservationAttachments } from '@/lib/services/reservation-attachments.service';
import { nestHeader, readNestForm } from "../../bridge";

const postSchema = z.object({
  fileName: z.string().min(1),
  mimeType: z.string().optional(),
  fileSize: z.number().int().optional(),
  kind: z.enum(['PASSPORT_SCAN', 'OTHER']).optional(),
  storageKey: z.string().optional(),
});


@Controller()
@UseGuards(HotelStaffGuard)
export class ReservationsIdAttachmentsController {
  @Get("api/reservations/:id/attachments")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.RESERVATIONS_READ);
    const { id } = httpReq.params;
    return serialize(await listReservationAttachments(id));
  
    });
    }

  @Post("api/reservations/:id/attachments")
  @HttpCode(200)
  post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.RESERVATIONS_WRITE);
    const { id } = httpReq.params;
    const contentType = nestHeader(httpReq, 'content-type') ?? '';
    if (contentType.includes('multipart/form-data')) {
      const { uploadReservationAttachmentFile } = await import(
        '@/lib/services/reservation-attachments.service'
      );
      const form = await readNestForm(httpReq);
      const file = form.get('file');
      if (!(file instanceof File)) {
        throw new HttpException({ error: 'file required' }, 400);
      }
      const kindRaw = String(form.get('kind') ?? 'OTHER');
      const kind = kindRaw === 'PASSPORT_SCAN' ? 'PASSPORT_SCAN' : 'OTHER';
      const buffer = Buffer.from(await file.arrayBuffer());
      const row = await uploadReservationAttachmentFile({
        reservationId: id,
        fileName: file.name || 'attachment.bin',
        mimeType: file.type || undefined,
        buffer,
        kind,
      });
      // Upload is 201; the JSON create path stays 200. The filter writes this success body.
      throw new HttpException(serialize(row), 201);
    }
    const body = postSchema.parse(httpReq.body);
    return serialize(await createReservationAttachment(id, body));
  
    });
    }
}
