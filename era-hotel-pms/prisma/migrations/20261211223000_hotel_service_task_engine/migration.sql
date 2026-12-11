-- Create-only: unified HK / service task engine (ADR D7).
-- Legacy HousekeepingTask and MaintenanceWorkOrder tables are not rewritten.

CREATE TYPE "HotelServiceTaskType" AS ENUM ('HOUSEKEEPING', 'MAINTENANCE', 'GUEST_SERVICE', 'INSPECTION');
CREATE TYPE "HotelServiceTaskPriority" AS ENUM ('LOW', 'NORMAL', 'HIGH', 'URGENT');
CREATE TYPE "HotelServiceTaskStatus" AS ENUM ('OPEN', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED');

CREATE TABLE "HotelTaskChecklistTemplate" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "taskType" "HotelServiceTaskType" NOT NULL,
    "defaultSlaMinutes" INTEGER,
    "items" JSONB NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "HotelTaskChecklistTemplate_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "HotelTaskChecklistTemplate_organizationId_code_key" ON "HotelTaskChecklistTemplate"("organizationId", "code");
CREATE INDEX "HotelTaskChecklistTemplate_organizationId_idx" ON "HotelTaskChecklistTemplate"("organizationId");
CREATE INDEX "HotelTaskChecklistTemplate_organizationId_taskType_isActive_idx" ON "HotelTaskChecklistTemplate"("organizationId", "taskType", "isActive");

CREATE TABLE "HotelServiceTask" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "type" "HotelServiceTaskType" NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "priority" "HotelServiceTaskPriority" NOT NULL DEFAULT 'NORMAL',
    "status" "HotelServiceTaskStatus" NOT NULL DEFAULT 'OPEN',
    "roomId" TEXT,
    "buildingId" TEXT,
    "reservationId" TEXT,
    "assigneeId" TEXT,
    "templateId" TEXT,
    "checklistState" JSONB,
    "photoKeys" JSONB,
    "slaMinutes" INTEGER,
    "dueAt" TIMESTAMP(3),
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "slaBreached" BOOLEAN NOT NULL DEFAULT false,
    "legacyHousekeepingTaskId" TEXT,
    "legacyWorkOrderId" TEXT,
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "HotelServiceTask_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "HotelServiceTask_legacyHousekeepingTaskId_key" ON "HotelServiceTask"("legacyHousekeepingTaskId");
CREATE UNIQUE INDEX "HotelServiceTask_legacyWorkOrderId_key" ON "HotelServiceTask"("legacyWorkOrderId");
CREATE INDEX "HotelServiceTask_organizationId_idx" ON "HotelServiceTask"("organizationId");
CREATE INDEX "HotelServiceTask_organizationId_status_idx" ON "HotelServiceTask"("organizationId", "status");
CREATE INDEX "HotelServiceTask_organizationId_type_status_idx" ON "HotelServiceTask"("organizationId", "type", "status");
CREATE INDEX "HotelServiceTask_buildingId_idx" ON "HotelServiceTask"("buildingId");
CREATE INDEX "HotelServiceTask_assigneeId_idx" ON "HotelServiceTask"("assigneeId");
CREATE INDEX "HotelServiceTask_dueAt_idx" ON "HotelServiceTask"("dueAt");

ALTER TABLE "HotelServiceTask" ADD CONSTRAINT "HotelServiceTask_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "HotelServiceTask" ADD CONSTRAINT "HotelServiceTask_buildingId_fkey" FOREIGN KEY ("buildingId") REFERENCES "HotelBuilding"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "HotelServiceTask" ADD CONSTRAINT "HotelServiceTask_reservationId_fkey" FOREIGN KEY ("reservationId") REFERENCES "Reservation"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "HotelServiceTask" ADD CONSTRAINT "HotelServiceTask_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "HotelTaskChecklistTemplate"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "HotelServiceTask" ADD CONSTRAINT "HotelServiceTask_legacyHousekeepingTaskId_fkey" FOREIGN KEY ("legacyHousekeepingTaskId") REFERENCES "HousekeepingTask"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "HotelServiceTask" ADD CONSTRAINT "HotelServiceTask_legacyWorkOrderId_fkey" FOREIGN KEY ("legacyWorkOrderId") REFERENCES "MaintenanceWorkOrder"("id") ON DELETE SET NULL ON UPDATE CASCADE;
