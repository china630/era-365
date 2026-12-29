import { Module } from "@nestjs/common";
import { AdminMaintenanceController } from "./admin-maintenance.controller";
import { InternalMaintenanceController } from "./internal-maintenance.controller";
import { MaintenanceService } from "./maintenance.service";

@Module({
  controllers: [AdminMaintenanceController, InternalMaintenanceController],
  providers: [MaintenanceService],
  exports: [MaintenanceService],
})
export class MaintenanceModule {}