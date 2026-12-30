import { Controller, HttpException, HttpCode, Post, Req } from "@nestjs/common";
import type { Request } from "express";
import { runInSatelliteTenant } from "@era/satellite-kit";
import { withHotelPublicHttp, nestHeader } from "../../bridge";
import { resolveOrganizationIdForFiscalDocument } from "@/lib/pool-tenant-resolve";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { applyE6FiscalStatusChanged } from '@/lib/services/fiscal-document.service';
const e6Schema = z.object({
  eventType: z.literal('invoice_fiscal_status_changed'),
  invoiceRef: z.string().min(1),
  fiscalStatus: z.string().min(1),
  fiscalExternalId: z.string().optional(),
  rejectionReason: z.string().optional(),
  updatedAt: z.string().optional(),
});

function verifyErpToken(request: Request): boolean {
  const expected = process.env.ERP_INBOUND_WEBHOOK_SECRET;
  if (!expected) return process.env.NODE_ENV !== 'production';
  const auth = request.headers.get('authorization');
  if (auth?.startsWith('Bearer ')) return auth.slice(7) === expected;
  const header = request.headers.get('x-erp-webhook-secret');
  return header === expected;
}

@Controller()
export class IntegrationErpInboundController {
  @Post("api/integration/erp/inbound")
  @HttpCode(200)
  async post_0(@Req() httpReq: Request) {
    return withHotelPublicHttp(httpReq, async () => {


  
    if (!verifyErpToken({ headers: { get: (name: string) => nestHeader(httpReq, name) }, url: new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1").toString() })) {
      throw new HttpException({ error: 'Unauthorized' }, 401);
    }
    const body = e6Schema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    const organizationId = await resolveOrganizationIdForFiscalDocument({ invoiceRef: body.invoiceRef });
    if (!organizationId) {
      throw new HttpException({ error: "Fiscal document not found" }, 404);
    }
    const doc = await runInSatelliteTenant(organizationId, async () => applyE6FiscalStatusChanged(body));
    return serialize({ applied: true, document: doc });
    });
  }
}
