import { Controller, HttpException, HttpCode, Post, Req } from "@nestjs/common";
import type { Request } from "express";
import { runWithStaffTenantIfPresent, nestHeader } from "../../bridge";
import { z } from 'zod';
import { enterRequestTenant } from '@/lib/request-organization';
import { assertEnvServiceToken } from '@era/satellite-kit';
import { recordInternalConsumption } from '@/lib/services/internal-consumption.service';
const bodySchema = z.object({
  organizationId: z.string().min(1),
  businessDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  sku: z.string().min(1),
  qty: z.number().finite(),
  warehouseCode: z.string().optional(),
  source: z.string().min(1).default('clinic'),
  sourceRef: z.string().min(1),
});

/** Clinic consumables for the night-audit quantity lines. Bearer SATELLITE_EVENT_SERVICE_TOKEN. */

@Controller()
export class InternalV1ConsumptionController {
  @Post("api/internal/v1/consumption")
  @HttpCode(200)
  async post_0(@Req() httpReq: Request) {
    return runWithStaffTenantIfPresent(httpReq, async () => {


  try {
    const gate = assertEnvServiceToken({
      expectedEnvKeys: ['SATELLITE_EVENT_SERVICE_TOKEN'],
      authorization: nestHeader(httpReq, 'authorization'),
      xServiceToken: nestHeader(httpReq, 'x-service-token'),
    });
    if (!gate.ok) throw new HttpException({ error: gate.error }, 401);
    const body = bodySchema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    enterRequestTenant(body.organizationId);
    const row = await recordInternalConsumption(body);
    return { id: row.id, sourceRef: row.sourceRef };
  } catch (err) {
    if (err instanceof HttpException) throw err;
    const message = err instanceof Error ? err.message : 'Consumption failed';
    throw new HttpException({ error: message }, 400);
  }
    });
  }
}
