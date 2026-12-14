import { Controller, Get, HttpCode, HttpException, Put, Req } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";
import { withClinicHttp, clinicRoute, clinicBody } from "../../bridge";
import { assertClinicAdminRoute } from "@/lib/auth/clinic-admin-guard";
import { auditMasterChange } from "@/lib/services/clinic-master-data.service";
import { expressKitHeaders } from "../../express-kit-headers";
import { prisma } from "@/lib/prisma";
import { requestOrganizationId } from "@/lib/request-organization";

const kindSchema = z.enum(["LAB", "DIAGNOSTIC", "VISIT"]);
const lineSchema = z.object({
  sku: z.string().min(1),
  qty: z.number().positive(),
  lossCoefficient: z.number().min(0).default(0),
  basis: z.enum(["PER_SERVICE", "PER_COLLECTION"]).default("PER_SERVICE"),
  financeProductId: z.string().nullable().optional(),
});
const putSchema = z.object({
  serviceKind: kindSchema,
  serviceId: z.string().min(1),
  lines: z.array(lineSchema),
});

@Controller()
export class AdminServiceConsumablesController {
  @Get("api/admin/service-consumables")
  @HttpCode(200)
  async get_0(@Req() httpReq: Request) {
    return withClinicHttp(httpReq, async () => {
      const guard = await assertClinicAdminRoute(clinicRoute(httpReq));
      if (guard.error) return clinicBody(guard.error);
      const serviceKind = kindSchema.parse(httpReq.query.serviceKind);
      const serviceId = z.string().min(1).parse(httpReq.query.serviceId);
      const rows = await prisma.serviceConsumableLine.findMany({
        where: { serviceKind, serviceId },
        orderBy: { sku: "asc" },
      });
      return rows.map((row) => ({
        id: row.id,
        sku: row.sku,
        qty: Number(row.qty),
        lossCoefficient: Number(row.lossCoefficient),
        basis: row.basis,
        financeProductId: row.financeProductId,
      }));
    });
  }

  @Put("api/admin/service-consumables")
  @HttpCode(200)
  async put_1(@Req() httpReq: Request) {
    return withClinicHttp(httpReq, async () => {
      const guard = await assertClinicAdminRoute(clinicRoute(httpReq));
      if (guard.error) return clinicBody(guard.error);
      const body = putSchema.parse(httpReq.body ?? {});
      const organizationId = requestOrganizationId();
      if (!organizationId) throw new HttpException({ error: "organization required" }, 400);
      const service = await prisma.diagnosticService.findFirst({
        where: { id: body.serviceId, organizationId },
        select: { id: true },
      });
      if (!service) throw new HttpException({ error: "service not found" }, 404);
      await prisma.$transaction(async (tx) => {
        await tx.serviceConsumableLine.deleteMany({
          where: { organizationId, serviceKind: body.serviceKind, serviceId: body.serviceId },
        });
        for (const line of body.lines) {
          await tx.serviceConsumableLine.create({
            data: {
              organizationId,
              serviceKind: body.serviceKind,
              serviceId: body.serviceId,
              sku: line.sku.trim(),
              qty: line.qty,
              lossCoefficient: line.lossCoefficient,
              basis: line.basis,
              financeProductId: line.financeProductId?.trim() || null,
            },
          });
        }
      });
      await auditMasterChange(
        { userId: guard.session.sub, request: expressKitHeaders(httpReq) },
        "serviceConsumableLine",
        body.serviceId,
        "REPLACE",
        { serviceKind: body.serviceKind, lineCount: body.lines.length },
      );
      return { ok: true };
    });
  }
}
