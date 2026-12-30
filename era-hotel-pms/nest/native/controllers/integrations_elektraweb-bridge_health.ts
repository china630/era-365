import { Controller, HttpCode, Get, Req } from "@nestjs/common";
import type { Request } from "express";
import { withHotelPublicHttp, nestHeader } from "../../bridge";
import { isFolkloreS2sToken, resolveSatelliteEventServiceToken, resolveSatelliteOrganizationId } from "@era/satellite-kit";
import { authenticateBridgeRequest } from "@/lib/integration/elektraweb-bridge/auth";
import { runInSatelliteTenant } from "@era/satellite-kit";
import { getElektrawebBridgePolicy, isElektrawebBridgeEnabled, isPolicyWriteEnabled } from "@/lib/integration/elektraweb-bridge/config";
import { getBridgeHealth } from "@/lib/integration/elektraweb-bridge/ingest";
import { countOutboxByStatus } from "@/lib/integration/elektraweb-bridge/outbox.service";


@Controller()
export class IntegrationsElektrawebBridgeHealthController {
  @Get("api/integrations/elektraweb-bridge/health")
  @HttpCode(200)
  async get_0(@Req() httpReq: Request) {
    return withHotelPublicHttp(httpReq, async () => {


  
    const authHeader = nestHeader(httpReq, "authorization");
    if (!authHeader) {
      return {
        enabled: isElektrawebBridgeEnabled(),
        organizationIdConfigured:
          resolveSatelliteOrganizationId({ allowFallback: true }).source !== "fallback",
        policyStore: "ElektrawebBridgePolicy",
        satelliteEventTokenFolklore: isFolkloreS2sToken(
          resolveSatelliteEventServiceToken(),
        ),
      };
    }

    const auth = await authenticateBridgeRequest({ headers: { get: (name: string) => nestHeader(httpReq, name) }, url: new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1").toString() });
    return runInSatelliteTenant(auth.organizationId, async () => {
      const health = getBridgeHealth();
      const policy = await getElektrawebBridgePolicy(auth.organizationId);
      const outbox = await countOutboxByStatus(auth.organizationId);
      return {
        ...health,
        writeEnabled: isPolicyWriteEnabled(policy),
        inboundEnabled: !!policy?.inboundEnabled,
        outbox,
        organizationId: auth.organizationId,
        elektrawebHotelId: auth.elektrawebHotelId,
        policyHotelId: policy?.elektrawebHotelId ?? null,
        authVia: auth.via,
        login: auth.login,
      };
    });
    });
  }
}
