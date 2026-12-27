-- CreateEnum
CREATE TYPE "StaffLoginAliasKind" AS ENUM ('LOGIN', 'PHONE');

-- CreateTable
CREATE TABLE "user_staff_login_aliases" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "user_id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "kind" "StaffLoginAliasKind" NOT NULL,
    "normalized_value" VARCHAR(320) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_staff_login_aliases_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "user_staff_login_aliases_organization_id_kind_normalized_value_key" ON "user_staff_login_aliases"("organization_id", "kind", "normalized_value");

-- CreateIndex
CREATE INDEX "user_staff_login_aliases_user_id_idx" ON "user_staff_login_aliases"("user_id");

-- AddForeignKey
ALTER TABLE "user_staff_login_aliases" ADD CONSTRAINT "user_staff_login_aliases_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_staff_login_aliases" ADD CONSTRAINT "user_staff_login_aliases_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;