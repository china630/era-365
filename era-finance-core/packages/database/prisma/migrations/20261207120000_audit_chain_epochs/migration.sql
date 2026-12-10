-- Audit hash-chain segments. Additive. Does not rewrite audit_logs.
CREATE TABLE "audit_chain_epochs" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "epoch" INTEGER NOT NULL,
    "key_id" VARCHAR(64) NOT NULL,
    "organization_id" UUID,
    "anchor_hash" TEXT,
    "started_at" TIMESTAMPTZ(6) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "audit_chain_epochs_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "audit_chain_epochs_organization_id_started_at_idx"
    ON "audit_chain_epochs"("organization_id", "started_at");

CREATE INDEX "audit_chain_epochs_epoch_idx" ON "audit_chain_epochs"("epoch");

CREATE UNIQUE INDEX "audit_chain_epochs_epoch_org_uidx"
    ON "audit_chain_epochs"("epoch", "organization_id")
    WHERE "organization_id" IS NOT NULL;

CREATE UNIQUE INDEX "audit_chain_epochs_epoch_platform_uidx"
    ON "audit_chain_epochs"("epoch")
    WHERE "organization_id" IS NULL;
