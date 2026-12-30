import { BadRequestException, Body, Controller, Get, Post, Query } from "@nestjs/common";
import { ServiceAuth } from "../../common/auth/service-auth.decorator";
import { WorkforceFnbStaffOutletService } from "./workforce-fnb-staff-outlet.service";

/** Service-token routes (F&B cp-fnb-staff-outlet.client). */
@ServiceAuth("controlPlaneOrSatellite")
@Controller("v1/internal/workforce/fnb")
export class WorkforceFnbStaffOutletInternalController {
  constructor(private readonly outlets: WorkforceFnbStaffOutletService) {}

  @Get("registry-ops-codes")
  async registryOpsCodes(@Query("organizationId") organizationIdRaw: string | undefined) {
    const organizationId = organizationIdRaw?.trim() ?? "";
    if (!organizationId) throw new BadRequestException("organizationId required");
    const codes = await this.outlets.listRegistryOpsCodes(organizationId);
    return { codes };
  }

  @Post("staff-outlet-access/replace")
  async replace(
    @Body()
    body: {
      organizationId?: string;
      employmentId?: string;
      outletCodes?: string[];
      primaryOutletCode?: string | null;
      actorUserId?: string | null;
      actorEmploymentId?: string | null;
      elevated?: boolean;
      clientFnbRevision?: number;
    },
  ) {
    const organizationId = body.organizationId?.trim() ?? "";
    const employmentId = body.employmentId?.trim() ?? "";
    if (!organizationId || !employmentId) {
      throw new BadRequestException("organizationId and employmentId required");
    }
    return this.outlets.replaceForEmployment(
      organizationId,
      employmentId,
      {
        outletCodes: body.outletCodes ?? [],
        primaryOutletCode: body.primaryOutletCode,
      },
      {
        actorUserId: body.actorUserId ?? null,
        actorEmploymentId: body.actorEmploymentId ?? null,
        elevated: body.elevated === true,
      },
      body.clientFnbRevision,
    );
  }

  @Post("staff-outlet-access/backfill")
  async backfill(
    @Body()
    body: {
      organizationId?: string;
      rows?: Array<{
        cpEmploymentId: string;
        outletCode: string;
        isPrimary: boolean;
        cpRevision?: number;
      }>;
    },
  ) {
    const organizationId = body.organizationId?.trim() ?? "";
    if (!organizationId) throw new BadRequestException("organizationId required");
    return this.outlets.backfillFromFnbExport(organizationId, body.rows ?? []);
  }
}