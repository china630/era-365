import { Controller, HttpException, HttpCode, Post, Req } from "@nestjs/common";
import type { Request } from "express";
import { runInSatelliteTenant } from "@era/satellite-kit";
import { withHotelPublicHttp, nestHeader } from "../../bridge";
import { resolveOrganizationIdForFiscalDocument } from "@/lib/pool-tenant-resolve";
import { z } from 'zod';
import { applyFiscalGlPostedStatus } from '@/lib/services/hotel-integration-status.service';
import { getSecret } from "@era/satellite-kit/secrets";
const bodySchema = z.object({
  fiscalDocumentId: z.string().uuid().optional(),
  invoiceNumber: z.string().optional(),
  glReference: z.string().min(1),
  glPostedAt: z.coerce.date().optional(),
});

/** Finance / 1C adapter callback — read-only GL posted status on fiscal document. */

@Controller()
export class IntegrationGlStatusController {
  @Post("api/integration/gl-status")
  @HttpCode(200)
  async post_0(@Req() httpReq: Request) {
    return withHotelPublicHttp(httpReq, async () => {


  
    const token = getSecret("SATELLITE_EVENT_SERVICE_TOKEN").trim();
    const auth = nestHeader(httpReq, 'authorization')?.replace(/^Bearer\s+/i, '').trim();
    if (token && auth !== token) {
      throw new HttpException({ error: 'Unauthorized' }, 401);
    }

    const body = bodySchema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    const organizationId = await resolveOrganizationIdForFiscalDocument({
      fiscalDocumentId: body.fiscalDocumentId,
      invoiceNumber: body.invoiceNumber,
    });
    if (!organizationId) {
      throw new HttpException({ error: "Fiscal document not found" }, 404);
    }
    const updated = await runInSatelliteTenant(organizationId, async () => applyFiscalGlPostedStatus(body));

    if (!updated) {
      throw new HttpException({ error: 'Fiscal document not found' }, 404);
    }

    return {
      id: updated.id,
      glPostedAt: updated.glPostedAt?.toISOString(),
      glReference: updated.glReference,
    };
    });
  }
}
