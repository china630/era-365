import { Controller, HttpException, HttpCode, Post, Req } from "@nestjs/common";
import type { Request } from "express";
import { runWithStaffTenantIfPresent, nestHeader } from "../../bridge";
import { z } from 'zod';
import { applyCommissionOffset } from '@/lib/services/agency-commission.service';
import { enterRequestTenant } from '@/lib/request-organization';
import { getSecret } from "@era/satellite-kit/secrets";
const bodySchema = z.object({
  organizationId: z.string().uuid(),
  lineIds: z.array(z.string().min(1)).min(1),
  financeOffsetId: z.string().min(1),
});

/** Finance → Hotel: AR↔AP offset marked commission lines PAID (P3). */

@Controller()
export class InternalV1AgencyCommissionCommissionOffsetAppliedController {
  @Post("api/internal/v1/agency-commission/commission-offset-applied")
  @HttpCode(200)
  async post_0(@Req() httpReq: Request) {
    return runWithStaffTenantIfPresent(httpReq, async () => {


  
    const token = getSecret("SATELLITE_EVENT_SERVICE_TOKEN").trim();
    const auth = nestHeader(httpReq, 'authorization')?.replace(/^Bearer\s+/i, '').trim();
    if (token && auth !== token) {
      throw new HttpException({ error: 'Unauthorized' }, 401);
    }
    const body = bodySchema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    enterRequestTenant(body.organizationId);
    return await applyCommissionOffset({
        lineIds: body.lineIds,
        financeOffsetId: body.financeOffsetId,
      });
    });
  }
}
