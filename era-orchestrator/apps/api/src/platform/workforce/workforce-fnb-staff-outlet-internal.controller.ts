import {
  BadRequestException,
  Body,
  Controller,
  Headers,
  Post,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { WorkforceFnbStaffOutletService } from "./workforce-fnb-staff-outlet.service";

@Controller("v1/internal/workforce/fnb")
export class WorkforceFnbStaffOutletInternalController {
  constructor(
    private readonly outlets: WorkforceFnbStaffOutletService,
    private readonly config: ConfigService,
  ) {}

  private assertServiceToken(header: string | undefined): void {
    const expected =
      this.config.get<string>("SATELLITE_EVENT_SERVICE_TOKEN")?.trim() ||
      this.config.get<string>("CONTROL_PLANE_SERVICE_TOKEN")?.trim() ||
      "";
    const got = header?.replace(/^Bearer\s+/i, "").trim() ?? "";
    if (!expected || !got || got !== expected) {
      throw new UnauthorizedException("Service token required");
    }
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
      managedOutletCodes?: string[] | null;
    },
  ) {
    this.assertServiceToken(authorization || xServiceToken);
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
      null,
      body.managedOutletCodes ?? null,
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
      }>;
    },
  ) {
    this.assertServiceToken(authorization || xServiceToken);
    const organizationId = body.organizationId?.trim() ?? "";
    if (!organizationId) throw new BadRequestException("organizationId required");
    return this.outlets.backfillFromFnbExport(organizationId, body.rows ?? []);
  }
}