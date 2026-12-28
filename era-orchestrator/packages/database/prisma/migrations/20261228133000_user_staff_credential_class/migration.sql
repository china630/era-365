CREATE TYPE "StaffCredentialClass" AS ENUM ('STAFF', 'MANAGER');

ALTER TABLE "users"
ADD COLUMN "staff_credential_class" "StaffCredentialClass" NOT NULL DEFAULT 'STAFF';