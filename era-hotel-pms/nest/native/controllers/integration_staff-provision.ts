import { Controller, HttpException, HttpCode, Post, Req } from "@nestjs/common";
import type { Request } from "express";
import { runWithStaffTenantIfPresent, nestHeader } from "../../bridge";
import { handleStaffProvisionEvent, SatelliteLoginTakenError, SatelliteTargetAmbiguousError } from "@/lib/staff-provision";
import { enterRequestTenant } from "@/lib/request-organization";
import { secretMatches, secretSource } from "@era/satellite-kit/secrets";
import { ensureManagedSecretsFresh } from "@era/satellite-kit/secrets/store";
/** Orchestrator fan-out: CP STAFF_PROVISIONED / STAFF_DEACTIVATED. */

@Controller()
export class IntegrationStaffProvisionController {
  @Post("api/integration/staff-provision")
  @HttpCode(200)
  async post_0(@Req() httpReq: Request) {
    return runWithStaffTenantIfPresent(httpReq, async () => {


  await ensureManagedSecretsFresh();
  const header = nestHeader(httpReq, "x-satellite-bridge-secret")?.trim() ?? "";
  if (secretSource("SATELLITE_BRIDGE_SECRET") === "missing") {
    if (process.env.NODE_ENV === "production") {
      throw new HttpException({ error: "Unauthorized" }, 401);
    }
  } else if (!secretMatches("SATELLITE_BRIDGE_SECRET", header)) {
    throw new HttpException({ error: "Unauthorized" }, 401);
  }

  try {
    const event = ((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body)) as { organizationId?: string };
    const organizationId =
      typeof event.organizationId === "string" ? event.organizationId.trim() : "";
    if (!organizationId) {
      throw new HttpException({ error: "organizationId required" }, 400);
    }
    enterRequestTenant(organizationId);
    const result = await handleStaffProvisionEvent(event);
    return result;
  } catch (err) {
    if (err instanceof HttpException) throw err;
    const message = err instanceof Error ? err.message : "Provision failed";
    const prismaCode =
      typeof err === "object" && err !== null && "code" in err
        ? String((err as { code: unknown }).code)
        : "";
    const code =
      err instanceof SatelliteLoginTakenError || prismaCode === "P2002"
        ? "LOGIN_TAKEN"
        : err instanceof SatelliteTargetAmbiguousError
          ? "TARGET_AMBIGUOUS"
          : undefined;
    const status =
      code === "LOGIN_TAKEN" || code === "TARGET_AMBIGUOUS" ? 409 : 400;
    return await (async () => { const __status = ( { status }).status ?? 200; if (__status !== 200) throw new HttpException({ error: message, ...(code ? { code } : {}) }, __status); return { error: message, ...(code ? { code } : {}) }; })();
  }
    });
  }
}
