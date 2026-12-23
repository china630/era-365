-- CreateTable
CREATE TABLE "FiscalSaleQueue" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "fiscalDeviceId" TEXT NOT NULL,
    "documentRef" TEXT NOT NULL,
    "intRef" TEXT NOT NULL,
    "status" VARCHAR(32) NOT NULL,
    "saleInputJson" TEXT NOT NULL,
    "resultJson" TEXT,
    "prevDocNumber" TEXT,
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FiscalSaleQueue_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "FiscalSaleQueue_organizationId_fiscalDeviceId_documentRef_key" ON "FiscalSaleQueue"("organizationId", "fiscalDeviceId", "documentRef");

-- CreateIndex
CREATE INDEX "FiscalSaleQueue_fiscalDeviceId_status_idx" ON "FiscalSaleQueue"("fiscalDeviceId", "status");

-- CreateIndex
CREATE INDEX "FiscalSaleQueue_organizationId_idx" ON "FiscalSaleQueue"("organizationId");