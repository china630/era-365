import { Controller, HttpCode, HttpException, Post, Req } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";
import { clinicBody, nestHeader, withClinicPublicHttp } from "../../bridge";
import { handleRouteError } from "@/lib/api-utils";
import { enterRequestTenant } from "@/lib/request-organization";
import { placeGroupMembers } from "@/domain/planning/group-hold.service";
import { getSecret } from "@era/satellite-kit/secrets";

const bodySchema = z.object({
  organizationId: z.string().min(1).max(80),
  groupCode: z.string().trim().min(1).max(64),
  members: z
    .array(
      z.object({
        key: z.string().min(1).max(80),
        displayName: z.string().trim().min(1).max(200),
        globalPersonId: z.string().max(80).nullable().optional(),
        hotelReservationId: z.string().max(80).nullable().optional(),
      }),
    )
    .max(200),
});

function assertBridgeSecret(req: Request) {
  const expected = getSecret("CLINIC_BRIDGE_SECRET").trim();
  if (!expected) throw new Error("CLINIC_BRIDGE_SECRET is required");
  const got = nestHeader(req, "x-clinic-bridge-secret");
  if (got !== expected) throw new Error("Invalid bridge secret");
}

/** Hotel rooming list → clinic seats inside the matching group hold. */
@Controller()
export class IntegrationGroupHoldPlaceController {
  @Post("api/integration/group-hold/place")
  @HttpCode(200)
  async post(@Req() httpReq: Request) {
    return withClinicPublicHttp(httpReq, async () => {
      try {
        assertBridgeSecret(httpReq);
        const body = bodySchema.parse(httpReq.body);
        enterRequestTenant(body.organizationId);
        if (body.members.length === 0) return { placed: 0, skipped: [] };
        return await placeGroupMembers({
          groupCode: body.groupCode,
          members: body.members,
        });
      } catch (err) {
        if (err instanceof HttpException) throw err;
        if (err instanceof Error && err.message === "Invalid bridge secret") {
          throw new HttpException({ error: "Unauthorized" }, 401);
        }
        return clinicBody(handleRouteError(err));
      }
    });
  }
}
