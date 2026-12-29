import { Controller, HttpCode, Post, Req, HttpException } from "@nestjs/common";
import type { Request } from "express";
import {
  nestHeader,
  withClinicHttp,
} from "../../bridge";
import { handleStaffProvisionEvent, SatelliteLoginTakenError, SatelliteTargetAmbiguousError } from "@/lib/staff-provision";
import {
  StaffProvisionLegacyLocalUserIdError,
  StaffProvisionMissingOrchestratorIdError,
  StaffProvisionOrchestratorUserIdMismatchError,
} from "@era/satellite-kit";
import { enterRequestTenant } from "@/lib/request-organization";
import { describeStaffCredentialRouteError } from "@era/satellite-kit";
import { satelliteBridgeHeaderOk, secretSource, getSecret } from "@era/satellite-kit/secrets";
import { ensureManagedSecretsFresh } from "@era/satellite-kit/secrets/store";

/** Orchestrator fan-out: CP STAFF_PROVISIONED / STAFF_DEACTIVATED. */

@Controller()
export class IntegrationStaffProvisionController {

  @Post("api/integration/staff-provision")
  @HttpCode(200)
  async post_0(
    @Req() httpReq: Request,
  ) {
    return withClinicHttp(httpReq, async () => {
      await ensureManagedSecretsFresh();
      const header = nestHeader(httpReq, "x-satellite-bridge-secret")?.trim() ?? "";
      const clinicAlias = getSecret("CLINIC_BRIDGE_SECRET").trim();
      if (secretSource("SATELLITE_BRIDGE_SECRET") === "missing" && !clinicAlias) {
        if (process.env.NODE_ENV === "production") {
          throw new HttpException({ error: "Unauthorized" }, 401);
        }
      } else if (!satelliteBridgeHeaderOk(header)) {
        throw new HttpException({ error: "Unauthorized" }, 401);
      }

  try {
    const event = (httpReq.body) as { organizationId?: string };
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
    const staffCredential = describeStaffCredentialRouteError(err);
    if (staffCredential) {
      throw new HttpException(staffCredential.body, staffCredential.status);
    }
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
          : err instanceof StaffProvisionLegacyLocalUserIdError
            ? err.code
            : err instanceof StaffProvisionMissingOrchestratorIdError
              ? err.code
              : err instanceof StaffProvisionOrchestratorUserIdMismatchError
                ? err.code
                : undefined;
    const status =
      code === "LOGIN_TAKEN" || code === "TARGET_AMBIGUOUS" ? 409 : 400;
    throw new HttpException({ error: message, ...(code ? { code } : {}) }, status);
  }

        });
  }
}
