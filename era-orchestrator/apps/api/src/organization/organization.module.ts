import { Module, forwardRef } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard";
import { PermissionsGuard } from "../common/guards/permissions.guard";
import { PrismaModule } from "../prisma/prisma.module";
import { SatelliteEventsModule } from "../satellite-events/satellite-events.module";
import { InternalOrganizationsController } from "./internal-organizations.controller";
import { OrganizationController } from "./organization.controller";
import { GuestAppController, GuestAppPublicController } from "./guest-app.controller";
import { GuestAppService } from "./guest-app.service";
import { OrganizationProfileController } from "./organization-profile.controller";
import { OrganizationProfileService } from "./organization-profile.service";
import { MembershipAccessService } from "./membership-access.service";
import { OrganizationService } from "./organization.service";
import { OrgAccessCredentialService } from "../admin/org-access-credential.service";

@Module({
  imports: [PrismaModule, AuthModule, forwardRef(() => SatelliteEventsModule)],
  controllers: [
    OrganizationController,
    OrganizationProfileController,
    GuestAppController,
    GuestAppPublicController,
    InternalOrganizationsController,
  ],
  providers: [
    OrganizationService,
    MembershipAccessService,
    OrganizationProfileService,
    GuestAppService,
    OrgAccessCredentialService,
    JwtAuthGuard,
    PermissionsGuard,
  ],
  exports: [OrganizationService, OrganizationProfileService, MembershipAccessService],
})
export class OrganizationModule {}
