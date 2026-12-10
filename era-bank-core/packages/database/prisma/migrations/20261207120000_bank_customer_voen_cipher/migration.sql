-- Cipher copy of bank_customers.voen. Plaintext voen is kept.
ALTER TABLE "bank_customers" ADD COLUMN "voen_cipher" TEXT;
ALTER TABLE "bank_customers" ADD COLUMN "voen_blind_index" TEXT;

CREATE INDEX "bank_customers_organization_id_voen_blind_index_idx"
    ON "bank_customers"("organization_id", "voen_blind_index");
