import { Controller, HttpCode, HttpException, Get, Post, Req } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";
import { serialize } from "@/lib/serialize";
import { assertPosBridgeOrPermission } from "@/lib/pos-bridge-auth";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { createPendingCharge } from "@/lib/services/settlement-hub.service";
import { runInSatelliteTenant, satelliteRuntimeConfig } from "@era/satellite-kit";
import { nestHeader, withHotelPublicHttp } from "../../bridge";

const schema = z
  .object({
    sourceSystem: z.enum(["FNB_POS", "CLINIC", "RETAIL"]),
    sourceOrgId: z.string().min(1),
    hotelOrganizationId: z.string().uuid().optional(),
    sourceRef: z.string().min(1),
    amount: z.number().finite(),
    sku: z.string().min(1).optional(),
    qty: z.number().int().refine((qty) => qty !== 0).optional(),
    revenueCode: z.string().min(1).max(32).optional(),
    currency: z.string().default("AZN"),
    description: z.string().min(1),
    payerLabel: z.string().optional(),
    globalPersonId: z.string().optional(),
    reservationId: z.string().uuid().optional(),
    basketRef: z.string().min(1).max(64).optional(),
  })
  .superRefine((body, ctx) => {
    if (body.amount !== 0 && !body.revenueCode?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["revenueCode"],
        message: "revenueCode is required when amount is not zero",
      });
    }
  });

@Controller()
export class SettlementPendingController {
  @Post("api/settlement/pending")
  @HttpCode(200)
  post_0(@Req() httpReq: Request) {
    return withHotelPublicHttp(httpReq, async () => {
      const bridgeOrg = await assertPosBridgeOrPermission(
        {
          headers: { get: (name: string) => nestHeader(httpReq, name) },
          url: new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1").toString(),
        },
        PERMISSIONS.FOLIO_PAYMENT,
      );
      const body = schema.parse(httpReq.body == null || httpReq.body === "" ? {} : httpReq.body);
      const orgFromHeader = nestHeader(httpReq, "x-era-organization-id")?.trim();
      const hotelOrganizationId = body.hotelOrganizationId?.trim() || orgFromHeader || bridgeOrg;
      if (satelliteRuntimeConfig().deploymentTopology === "SHARED" && !hotelOrganizationId) {
        throw new HttpException({ error: "hotelOrganizationId required on SHARED pool" }, 400);
      }
      return runInSatelliteTenant(hotelOrganizationId, async () => {
        const headerKey = nestHeader(httpReq, "idempotency-key")?.trim();
        const idempotencyKey = headerKey || `${body.sourceSystem.toLowerCase()}-${body.sourceRef}`;
        const { hotelOrganizationId: _hotelOrganizationId, ...charge } = body;

        const result = await createPendingCharge({
          ...charge,
          idempotencyKey,
        });

        const payload = serialize({
          ...result.charge,
          idempotent: result.idempotent,
        });
        if (result.idempotent) return payload;
        throw new HttpException(payload, 201);
      });
    });
  }

  @Get("api/settlement/pending")
  @HttpCode(200)
  get_1(@Req() httpReq: Request) {
    const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");
    return withHotelPublicHttp(httpReq, async () => {
      const organizationId = await assertPosBridgeOrPermission(
        {
          headers: { get: (name: string) => nestHeader(httpReq, name) },
          url: new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1").toString(),
        },
        PERMISSIONS.FOLIO_PAYMENT,
      );
      return runInSatelliteTenant(organizationId, async () => {
        const status = (requestUrl.searchParams.get("status") ?? "PENDING") as "PENDING" | "PAID" | "VOID";
        const { listPendingCharges } = await import("@/lib/services/settlement-hub.service");
        const rows = await listPendingCharges(status);
        return serialize(rows);
      });
    });
  }
}
