import { Controller, HttpCode, Post, Req, UseGuards, HttpException } from "@nestjs/common";
import { ClinicApiGuard, readClinicSession } from "../clinic-api.guard";
import type { Request } from "express";
import { withClinicStaff, clinicBody } from "../../bridge";
import { z } from "zod";
import { assertEpisodeDataScope } from "@/lib/auth/clinic-data-scope";
import { isPlatformSuperAdminUser } from "@/lib/auth/platform-super-admin";
import {
  commitPackageAssignV3,
  PackageAssignV3Error,
  previewPackageAssignV3,
} from "@/domain/sanatorium/package-assign-v3.service";
import type { V3Request } from "@/domain/sanatorium/package-assign-v3-plan";

const lane = z.object({
  procedureCode: z.string().min(1),
  autoTarget: z.number().int().min(0).max(40),
  kind: z.enum(["package", "paid"]),
});

const schema = z.object({
  baseVersion: z.string().optional(),
  lanes: z.array(lane).max(40).optional(),
  cellAdds: z
    .array(
      z.object({
        procedureCode: z.string().min(1),
        ymd: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        time: z.string().regex(/^\d{2}:\d{2}$/).optional(),
        confirmedPaid: z.boolean().optional(),
      }),
    )
    .max(40)
    .optional(),
  moves: z
    .array(
      z.object({
        orderId: z.string().min(1),
        toYmd: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        time: z.string().regex(/^\d{2}:\d{2}$/).optional(),
      }),
    )
    .max(40)
    .optional(),
  cancels: z.array(z.object({ orderId: z.string().min(1) })).max(40).optional(),
  unplacedPaidAdds: z
    .array(
      z.object({
        procedureCode: z.string().min(1),
        ymd: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        confirmed: z.boolean().optional(),
      }),
    )
    .max(40)
    .optional(),
  unplacedPackageContinue: z.array(z.object({ procedureCode: z.string().min(1) })).max(40).optional(),
  answers: z
    .object({
      checkoutMorning: z.enum(["place", "skip"]).optional(),
      addAsPaid: z.enum(["paid", "skip"]).optional(),
      holes: z.enum(["continue", "fresh"]).optional(),
    })
    .optional(),
  bathLayout: z.enum(["continue", "fresh"]).optional(),
});

async function gate(httpReq: Request) {
  const session = readClinicSession(httpReq);
  if (!session) throw new HttpException({ error: "Unauthorized" }, 401);
  if (!isPlatformSuperAdminUser({ email: session.email, login: session.login })) {
    throw new HttpException({ error: "Forbidden" }, 403);
  }
  const { id } = httpReq.params;
  const scopeDenied = await assertEpisodeDataScope(session, id);
  return { session, id, scopeDenied };
}

@Controller()
export class SanatoriumEpisodesIdPackageAssignV3Controller {
  @UseGuards(ClinicApiGuard)
  @Post("api/sanatorium/episodes/:id/package-assign/v3/preview")
  @HttpCode(200)
  async preview(@Req() httpReq: Request) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      const gated = await gate(httpReq);
      if (gated.scopeDenied) return clinicBody(gated.scopeDenied);
      const body = schema.parse(httpReq.body) as V3Request;
      try {
        return await previewPackageAssignV3(gated.id, body);
      } catch (err) {
        if (err instanceof PackageAssignV3Error) {
          throw new HttpException({ error: err.message, code: err.code, board: err.board }, err.status);
        }
        throw err;
      }
    });
  }

  @UseGuards(ClinicApiGuard)
  @Post("api/sanatorium/episodes/:id/package-assign/v3/commit")
  @HttpCode(200)
  async commit(@Req() httpReq: Request) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      const gated = await gate(httpReq);
      if (gated.scopeDenied) return clinicBody(gated.scopeDenied);
      const body = schema.parse(httpReq.body) as V3Request;
      try {
        return await commitPackageAssignV3(gated.id, body, gated.session.sub);
      } catch (err) {
        if (err instanceof PackageAssignV3Error) {
          throw new HttpException({ error: err.message, code: err.code, board: err.board }, err.status);
        }
        throw err;
      }
    });
  }
}
