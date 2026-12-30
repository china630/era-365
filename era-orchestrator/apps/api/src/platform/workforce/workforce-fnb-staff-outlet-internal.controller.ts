import { BadRequestException, Body, Controller, Get, Headers, Post, Query } from "@nestjs/common";
import { Public } from "../../auth/decorators/public.decorator";
import { assertMatchingServiceToken } from "../../common/utils/internal-service-token.util";
import { WorkforceFnbStaffOutletService } from "./workforce-fnb-staff-outlet.service";

/** Service-token routes (F&B cp-fnb-staff-outlet.client). Skip user JWT; assert token in-handler. */
@Public()
@Controller("v1/internal/workforce/fnb")
export class WorkforceFnbStaffOutletInternalController {
  constructor(private readonly outlets: WorkforceFnbStaffOutletService) {}

  private assertServiceToken(
    authorization: string | undefined,
    xServiceToken: string | undefined,
  ): void {
    assertMatchingServiceToken(authorization, xServiceToken);
  }

  @Get("registry-ops-codes")
  async registryOpsCodes(
    @Headers("authorization") authorization: string | undefined,
    @Headers("x-service-token") xServiceToken: string | undefined,
    @Query("organizationId") organizationIdRaw: string | undefined,
  ) {
    this.assertServiceToken(authorization, xServiceToken);
    const organizationId = organizationIdRaw?.trim() ?? "";
    if (!organizationId) throw new BadRequestException("organizationId required");
    const codes = await this.outlets.listRegistryOpsCodes(organizationId);
    return { codes };
  }

  @Post("staff-outlet-access/replace")
  async replace(
    @Headers("authorization") authorization: string | undefined,
    @Headers("x-service-token") xServiceToken: string | undefined,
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
    this.assertServiceToken(authorization, xServiceToken);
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
    @Headers("authorization") authorization: string | undefined,
    @Headers("x-service-token") xServiceToken: string | undefined,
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
    this.assertServiceToken(authorization, xServiceToken);
    const organizationId = body.organizationId?.trim() ?? "";
    if (!organizationId) throw new BadRequestException("organizationId required");
    return this.outlets.backfillFromFnbExport(organizationId, body.rows ?? []);
  }
}