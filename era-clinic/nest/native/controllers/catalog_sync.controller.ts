import { Controller, HttpCode, Post, Req } from "@nestjs/common";
import type { Request } from "express";
import {
  withClinicPublicHttp,
  runWithClinicTenant,
  clinicRoute,
  clinicBody,
} from "../../bridge";
import { assertClinicAdminRoute } from "@/lib/auth/clinic-admin-guard";
import { recordCatalogPriceIfChanged } from "@/domain/catalog/catalog-price-history";
import {
  pushClinicSkusToFinance,
  fetchFinanceServiceCatalog,
  upsertServiceCatalogFinanceRows,
} from "@/lib/services/clinic-master-data.service";

@Controller()
export class CatalogSyncController {
  @Post("api/catalog/sync")
  @HttpCode(200)
  async post_0(@Req() httpReq: Request) {
    return withClinicPublicHttp(httpReq, async () => {
      const guard = await assertClinicAdminRoute(clinicRoute(httpReq));
      if (guard.error) return clinicBody(guard.error);
      return runWithClinicTenant(guard.session, async () => {
        const organizationId = guard.session.organizationId;
        const pushed = await pushClinicSkusToFinance(organizationId);
        const items = await fetchFinanceServiceCatalog(organizationId);
        if (items.length === 0) {
          return { synced: 0, pushed, source: "unavailable" };
        }

        await upsertServiceCatalogFinanceRows(organizationId, items);
        for (const item of items) {
          const listAmount = item.amount > 0 ? item.amount : null;
          await recordCatalogPriceIfChanged({
            organizationId,
            code: item.code,
            amount: item.amount,
            listAmount,
          });
        }

        return { synced: items.length, pushed, source: "finance" };
      });
    });
  }
}