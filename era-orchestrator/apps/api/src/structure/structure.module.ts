import { Module } from "@nestjs/common";
import { AccessControlModule } from "../access/access-control.module";
import { PrismaModule } from "../prisma/prisma.module";
import { SatelliteEventsModule } from "../satellite-events/satellite-events.module";
import { FnbOutletMaterializeService } from "./fnb-outlet-materialize.service";
import { FnbStaffOutletSyncService } from "./fnb-staff-outlet-sync.service";
import { StructureController } from "./structure.controller";
import { StructureInternalController } from "./structure-internal.controller";
import { StructureService } from "./structure.service";

@Module({
  imports: [PrismaModule, AccessControlModule, SatelliteEventsModule],
  controllers: [StructureController, StructureInternalController],
  providers: [StructureService, FnbOutletMaterializeService, FnbStaffOutletSyncService],
  exports: [StructureService, FnbOutletMaterializeService, FnbStaffOutletSyncService],
})
export class StructureModule {}
