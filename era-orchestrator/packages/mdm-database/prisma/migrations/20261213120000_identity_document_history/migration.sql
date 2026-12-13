-- Create-only: passport history (one current row per kind) and scan keys. Bytes stay in object storage.

ALTER TABLE "person_identity_documents" ADD COLUMN "issuing_organisation_cipher" TEXT;
ALTER TABLE "person_identity_documents" ADD COLUMN "birth_country" VARCHAR(2);
ALTER TABLE "person_identity_documents" ADD COLUMN "living_country" VARCHAR(2);
ALTER TABLE "person_identity_documents" ADD COLUMN "is_current" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "person_identity_documents" ADD COLUMN "superseded_at" TIMESTAMP(3);

DROP INDEX IF EXISTS "person_identity_documents_person_id_kind_key";

CREATE INDEX IF NOT EXISTS "person_identity_documents_person_id_kind_idx"
  ON "person_identity_documents"("person_id", "kind");

CREATE INDEX IF NOT EXISTS "person_identity_documents_person_id_is_current_idx"
  ON "person_identity_documents"("person_id", "is_current");

CREATE UNIQUE INDEX IF NOT EXISTS "person_identity_documents_current_kind_key"
  ON "person_identity_documents"("person_id", "kind")
  WHERE "is_current";

CREATE TABLE IF NOT EXISTS "person_identity_document_scans" (
  "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
  "document_id" UUID NOT NULL,
  "page_index" INTEGER NOT NULL DEFAULT 0,
  "role" TEXT NOT NULL DEFAULT 'PAGE',
  "storage_key" TEXT NOT NULL,
  "content_type" TEXT NOT NULL,
  "byte_size" INTEGER NOT NULL,
  "sha256" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "person_identity_document_scans_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "person_identity_document_scans_document_id_role_page_index_key"
  ON "person_identity_document_scans"("document_id", "role", "page_index");

CREATE INDEX IF NOT EXISTS "person_identity_document_scans_document_id_idx"
  ON "person_identity_document_scans"("document_id");

DO $$ BEGIN
  ALTER TABLE "person_identity_document_scans"
    ADD CONSTRAINT "person_identity_document_scans_document_id_fkey"
    FOREIGN KEY ("document_id") REFERENCES "person_identity_documents"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
