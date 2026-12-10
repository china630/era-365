import { Controller, HttpCode, Get, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { serialize } from '@/lib/serialize';
import {
  listActiveMedicalPackageChoices,
  countActiveMedicalPackages,
  listSellablePackages,
} from '@/lib/services/hotel-sellable-package.service';
import { isSanatoriumModuleActive } from '@/lib/sanatorium-module';
import { requestOrganizationId } from '@/lib/request-organization';


@Controller()
@UseGuards(HotelStaffGuard)
export class FoSellablePackagesController {
  @Get('api/fo/sellable-packages')
  @HttpCode(200)
  get(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

        const org = requestOrganizationId();
        const sanatorium = await isSanatoriumModuleActive(org);
        if (!sanatorium) {
          return {
            sanatorium: false,
            activeMedical: 0,
            medicalChoices: [],
            infoturCodes: [],
          };
        }
        const [medicalChoices, activeMedical, infotur] = await Promise.all([
          listActiveMedicalPackageChoices(),
          countActiveMedicalPackages(),
          listSellablePackages({ family: 'INFOTUR', activeOnly: true }),
        ]);
        return serialize({
            sanatorium: true,
            activeMedical,
            medicalChoices,
            infoturCodes: infotur.map((r) => r.code),
          });
    });
  }
}
