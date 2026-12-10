-- Nullable phone blind index. Existing rows stay readable; the re-encrypt job fills it.
ALTER TABLE "global_natural_persons" ADD COLUMN "phone_blind_index" TEXT;

CREATE INDEX "global_natural_persons_phone_blind_index_idx"
    ON "global_natural_persons"("phone_blind_index");
