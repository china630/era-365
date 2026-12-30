import { Controller, HttpException, HttpCode, Post, Req } from "@nestjs/common";
import type { Request } from "express";
import { runInSatelliteTenant } from "@era/satellite-kit";
import { withHotelPublicHttp, nestHeader } from "../../bridge";
import { z } from 'zod';
import { applyCityLedgerPaymentFromFinance } from '@/lib/services/city-ledger-gate.service';
import { getSecret } from "@era/satellite-kit/secrets";
const bodySchema = z.object({
  folioId: z.string().min(1),
  invoiceId: z.string().min(1),
  paymentId: z.string().min(1),
  amount: z.number().positive(),
  currency: z.literal('AZN'),
  fullyPaid: z.boolean(),
});

/**
 * Finance -> Hotel callback: apply allocated AR payment into hotel folio.
 * Idempotent by `paymentId` (stored into FolioPayment.registerRef).
 */

@Controller()
export class InternalV1CityLedgerPaymentAppliedController {
  @Post("api/internal/v1/city-ledger/payment-applied")
  @HttpCode(200)
  async post_0(@Req() httpReq: Request) {
    return withHotelPublicHttp(httpReq, async () => {


  
    const token = getSecret("SATELLITE_EVENT_SERVICE_TOKEN").trim();
    const auth = nestHeader(httpReq, 'authorization')?.replace(/^Bearer\s+/i, '').trim();
    if (token && auth !== token) {
      throw new HttpException({ error: 'Unauthorized' }, 401);
    }

    const body = bodySchema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    const { resolveOrganizationIdForFolioId } = await import("@/lib/pool-tenant-resolve");
    const organizationId =
      nestHeader(httpReq, "x-era-organization-id")?.trim() ||
      (await resolveOrganizationIdForFolioId(body.folioId));
    if (!organizationId) {
      throw new HttpException({ error: "Folio not found" }, 404);
    }

    const result = await runInSatelliteTenant(organizationId, async () =>
      applyCityLedgerPaymentFromFinance(body),
    );
    if (result === null) {
      throw new HttpException({ error: 'Folio not found' }, 404);
    }

    if (result.alreadyApplied) {
      return {
        id: result.id,
        paymentId: result.paymentId,
        folioId: result.folioId,
        balance: result.balance,
        status: result.status,
        alreadyApplied: true,
      };
    }

    return {
      id: result.id,
      paymentId: result.paymentId,
      folioId: result.folioId,
      balance: result.balance,
      status: result.status,
    };
    });
  }
}
