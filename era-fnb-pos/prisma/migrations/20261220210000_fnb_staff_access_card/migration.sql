-- Staff access-card hash on StaffRoster. Create-only. Raw track / UID is never stored.

ALTER TABLE "staff_rosters" ADD COLUMN "access_card_hash" TEXT;
ALTER TABLE "staff_rosters" ADD COLUMN "access_card_last4" TEXT;
ALTER TABLE "staff_rosters" ADD COLUMN "access_card_bound_at" TIMESTAMP(3);

CREATE UNIQUE INDEX "staff_rosters_organization_id_access_card_hash_key" ON "staff_rosters"("organization_id", "access_card_hash");
CREATE INDEX "staff_rosters_organization_id_access_card_hash_idx" ON "staff_rosters"("organization_id", "access_card_hash");
