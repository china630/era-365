import {
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
} from "@nestjs/common";
import { ServiceAuth } from "../common/auth/service-auth.decorator";
import { parsePublicOrgNumberParam } from "./public-org-number";
import { GuestAppService } from "./guest-app.service";
import { OrganizationProfileService } from "./organization-profile.service";
import { OrgAccessCredentialService } from "../admin/org-access-credential.service";

@ServiceAuth("controlPlaneOrSatellite")
@Controller("internal/v1/organizations")
export class InternalOrganizationsController {
  constructor(
    private readonly profiles: OrganizationProfileService,
    private readonly access: OrgAccessCredentialService,
    private readonly guestApp: GuestAppService,
  ) {}

  @Get("by-public-number/:orgNo")
  async byPublicNumber(@Param("orgNo") orgNoRaw: string) {
    const orgNo = parsePublicOrgNumberParam(orgNoRaw);
    if (orgNo == null) {
      throw new NotFoundException("Organization not found");
    }
    const org = await this.profiles.findByPublicNumber(orgNo);
    if (!org) {
      throw new NotFoundException("Organization not found");
    }
    return {
      organizationId: org.id,
      publicOrgNumber: org.publicOrgNumber,
      name: org.name,
    };
  }

  @Get(":id/guest-app-snapshot")
  async guestAppSnapshot(@Param("id", ParseUUIDPipe) organizationId: string) {
    return this.guestApp.getBrand(organizationId);
  }

  @Get(":id/profile-snapshot")
  async profileSnapshot(@Param("id", ParseUUIDPipe) organizationId: string) {
    return this.profiles.getSnapshot(organizationId);
  }

  @Patch(":id/profile-bank-line")
  async patchProfileBankLine(
    @Param("id", ParseUUIDPipe) organizationId: string,
    @Body() body: { bankLine?: string | null },
  ) {
    const bankLine =
      body?.bankLine === undefined || body.bankLine === null
        ? null
        : String(body.bankLine);
    return this.profiles.patchBankLineFromService(organizationId, bankLine);
  }

  @Get(":id/access/:code")
  async accessMaterial(
    @Param("id", ParseUUIDPipe) organizationId: string,
    @Param("code") code: string,
  ) {
    return this.access.resolveForService(organizationId, code);
  }
}