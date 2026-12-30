import { Controller, HttpCode, Post, Req, HttpException } from "@nestjs/common";
import type { Request } from "express";
import { nestHeader, withClinicPublicHttp } from "../../bridge";
import { expressKitHeaders } from "../../express-kit-headers";
import { z, ZodError } from "zod";
import { getSecret } from "@era/satellite-kit/secrets";
import { runWithSatelliteTenant } from "@era/satellite-kit";
import { validateProcedureCompatibility } from "@/lib/procedure-compatibility.service";
import { resolveProcedureValidateOrganizationId } from "@/lib/procedure-validate-org";

const schema = z.object({
  organizationId: z.string().uuid().optional(),
  procedureCode: z.string().min(1),
  startAt: z.coerce.date(),
  endAt: z.coerce.date(),
  existing: z.array(
    z.object({
      procedureCode: z.string(),
      startAt: z.coerce.date(),
      endAt: z.coerce.date(),
    }),
  ),
});

function verifyInternalToken(request: Request): boolean {
  const token =
    process.env.CLINIC_INTERNAL_SERVICE_TOKEN?.trim() ||
    getSecret("SATELLITE_EVENT_SERVICE_TOKEN").trim();
  if (!token) return process.env.NODE_ENV !== "production";
  const auth = nestHeader(request, "authorization");
  return auth === `Bearer ${token}`;
}

@Controller()
export class InternalV1ProcedureValidateController {
  @Post("api/internal/v1/procedure-validate")
  @HttpCode(200)
  async post_0(@Req() httpReq: Request) {
    return withClinicPublicHttp(httpReq, async () => {
      if (!verifyInternalToken(httpReq)) {
        throw new HttpException({ error: "Unauthorized" }, 401);
      }
      let body: z.infer<typeof schema>;
      try {
        body = schema.parse(httpReq.body);
      } catch (err) {
        if (err instanceof ZodError) {
          throw new HttpException({ error: "Invalid request body", issues: err.issues }, 400);
        }
        throw err;
      }
      const organizationId = await resolveProcedureValidateOrganizationId(
        body.organizationId,
        nestHeader(httpReq, "x-era-organization-id"),
        expressKitHeaders(httpReq),
      );
      return runWithSatelliteTenant({ organizationId }, async () => {
        const violations = await validateProcedureCompatibility({
          candidateCode: body.procedureCode,
          startAt: body.startAt,
          endAt: body.endAt,
          existing: body.existing,
        });
        return { ok: violations.length === 0, violations };
      });
    });
  }
}