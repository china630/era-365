import { Controller, Get, HttpCode, Put, Req } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";
import { withClinicHttp, clinicRoute, clinicBody } from "../../bridge";
import { assertClinicAdminRoute } from "@/lib/auth/clinic-admin-guard";
import { auditMasterChange } from "@/lib/services/clinic-master-data.service";
import { expressKitHeaders } from "../../express-kit-headers";
import {
  getConsumableDeliverySetting,
  setConsumableDeliverySetting,
} from "@/domain/procedure/service-consumable-resolver";
import { parseConsumableDeliverySetting } from "@/domain/procedure/consumable-delivery";

const putSchema = z.object({
  mode: z.enum(["AUTO", "NIGHT_AUDIT", "DIRECT"]),
});

@Controller()
export class AdminConsumableDeliveryController {
  @Get("api/admin/consumable-delivery")
  @HttpCode(200)
  async get_0(@Req() httpReq: Request) {
    return withClinicHttp(httpReq, async () => {
      const guard = await assertClinicAdminRoute(clinicRoute(httpReq));
      if (guard.error) return clinicBody(guard.error);
      const mode = await getConsumableDeliverySetting();
      return { mode };
    });
  }

  @Put("api/admin/consumable-delivery")
  @HttpCode(200)
  async put_1(@Req() httpReq: Request) {
    return withClinicHttp(httpReq, async () => {
      const guard = await assertClinicAdminRoute(clinicRoute(httpReq));
      if (guard.error) return clinicBody(guard.error);
      const body = putSchema.parse(httpReq.body ?? {});
      const mode = parseConsumableDeliverySetting(body.mode);
      await setConsumableDeliverySetting(mode);
      await auditMasterChange(
        { userId: guard.session.sub, request: expressKitHeaders(httpReq) },
        "clinicCutoverPolicy",
        "consumableDeliveryMode",
        "SET",
        { mode },
      );
      return { mode };
    });
  }
}
