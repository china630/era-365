import { Controller, HttpException, HttpCode, Post, Req } from "@nestjs/common";
import type { Request } from "express";
import { runInSatelliteTenant } from "@era/satellite-kit";
import { withHotelPublicHttp, nestHeader } from "../../bridge";
import { z } from "zod";
import { exportHotelOrgSlice, hotelSliceMetaSummary } from "@/lib/placement-slice.service";
import { getSecret } from "@era/satellite-kit/secrets";
const bodySchema = z.object({
  organizationId: z.string().uuid(),
  includeRows: z.boolean().optional().default(true),
});


function assertServiceToken(request: Request): boolean {
  const token = getSecret("SATELLITE_EVENT_SERVICE_TOKEN").trim();
  if (!token) return process.env.NODE_ENV !== "production";
  const auth = request.headers
    .get("authorization")
    ?.replace(/^Bearer\s+/i, "")
    .trim();
  return auth === token;
}

/** Full hotel org slice (formatVersion 2) for PlacementJob. */

@Controller()
export class InternalV1PlacementExportSliceController {
  @Post("api/internal/v1/placement/export-slice")
  @HttpCode(200)
  async post_0(@Req() httpReq: Request) {
    return withHotelPublicHttp(httpReq, async () => {


  
    if (!assertServiceToken({ headers: { get: (name: string) => nestHeader(httpReq, name) }, url: new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1").toString() })) throw new HttpException({ error: "Unauthorized" }, 401);
    const body = bodySchema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    return runInSatelliteTenant(body.organizationId, async () => {
    const slice = await exportHotelOrgSlice(body.organizationId);
    const summary = hotelSliceMetaSummary(slice);
    if (!body.includeRows) return summary;
    return { ...summary, rows: slice.rows };
    });
    });
  }
}
