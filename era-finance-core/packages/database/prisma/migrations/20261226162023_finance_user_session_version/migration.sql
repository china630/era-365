/*
  Warnings:

  - You are about to drop the column `issuing_country` on the `employees` table. All the data in the column will be lost.
  - You are about to drop the column `passport_blind_index` on the `employees` table. All the data in the column will be lost.
  - The `current_credit_tier` column on the `organizations` table would be dropped and recreated. This will lead to data loss if there is data in the column.

*/
-- DropForeignKey
ALTER TABLE "accounts" DROP CONSTRAINT "accounts_accounting_book_id_fkey";

-- DropForeignKey
ALTER TABLE "uncosted_stock_lines" DROP CONSTRAINT "uncosted_stock_lines_organization_id_fkey";

-- DropIndex
DROP INDEX "counterparties_global_person_id_idx";

-- DropIndex
DROP INDEX "employees_global_person_id_idx";

-- DropIndex
DROP INDEX "fiscal_year_closes_organization_id_year_key";

-- DropIndex
DROP INDEX "organization_bundles_organization_id_idx";

-- DropIndex
DROP INDEX "transactions_organization_id_reverses_transaction_id_idx";

-- AlterTable
ALTER TABLE "agency_city_ledger_snapshots" ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMP(3);

-- AlterTable
ALTER TABLE "budget_commitments" ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMP(3);

-- AlterTable
ALTER TABLE "budget_lines" ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMP(3);

-- AlterTable
ALTER TABLE "budget_years" ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMP(3),
ALTER COLUMN "updated_at" SET DATA TYPE TIMESTAMP(3);

-- AlterTable
ALTER TABLE "cash_order_subtypes" ALTER COLUMN "updated_at" DROP DEFAULT;

-- AlterTable
ALTER TABLE "contract_amendments" ALTER COLUMN "activated_at" SET DATA TYPE TIMESTAMP(3),
ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMP(3),
ALTER COLUMN "updated_at" DROP DEFAULT,
ALTER COLUMN "updated_at" SET DATA TYPE TIMESTAMP(3);

-- AlterTable
ALTER TABLE "contract_commitments" ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMP(3);

-- AlterTable
ALTER TABLE "contract_lines" ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMP(3);

-- AlterTable
ALTER TABLE "contracts" ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMP(3),
ALTER COLUMN "updated_at" SET DATA TYPE TIMESTAMP(3);

-- AlterTable
ALTER TABLE "employee_documents" ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMP(3);

-- AlterTable
ALTER TABLE "employees" DROP COLUMN "issuing_country",
DROP COLUMN "passport_blind_index";

-- AlterTable
ALTER TABLE "fixed_asset_monthly_usage" ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMP(3),
ALTER COLUMN "updated_at" DROP DEFAULT,
ALTER COLUMN "updated_at" SET DATA TYPE TIMESTAMP(3);

-- AlterTable
ALTER TABLE "landing_module_marketing" ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMP(3),
ALTER COLUMN "updated_at" DROP DEFAULT,
ALTER COLUMN "updated_at" SET DATA TYPE TIMESTAMP(3);

-- AlterTable
ALTER TABLE "manufacturing_orders" ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMP(3),
ALTER COLUMN "updated_at" DROP DEFAULT,
ALTER COLUMN "updated_at" SET DATA TYPE TIMESTAMP(3);

-- AlterTable
ALTER TABLE "migration_draft_batches" ALTER COLUMN "updated_at" DROP DEFAULT;

-- AlterTable
ALTER TABLE "organization_posting_roles" ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMP(3),
ALTER COLUMN "updated_at" SET DATA TYPE TIMESTAMP(3);

-- AlterTable
ALTER TABLE "organization_subscriptions" ALTER COLUMN "expires_at" SET DATA TYPE TIMESTAMPTZ(6),
ALTER COLUMN "is_trial" SET DEFAULT true;

-- AlterTable
ALTER TABLE "organizations" DROP COLUMN "current_credit_tier",
ADD COLUMN     "current_credit_tier" "TariffTier";

-- AlterTable
ALTER TABLE "pay_application_lines" ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMP(3);

-- AlterTable
ALTER TABLE "pay_applications" ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMP(3),
ALTER COLUMN "updated_at" DROP DEFAULT,
ALTER COLUMN "updated_at" SET DATA TYPE TIMESTAMP(3);

-- AlterTable
ALTER TABLE "purchase_requests" ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMP(3),
ALTER COLUMN "updated_at" SET DATA TYPE TIMESTAMP(3);

-- AlterTable
ALTER TABLE "satellite_events_processed" ALTER COLUMN "processed_at" SET DATA TYPE TIMESTAMP(3);

-- AlterTable
ALTER TABLE "supplier_scorecards" ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMP(3),
ALTER COLUMN "updated_at" SET DATA TYPE TIMESTAMP(3);

-- AlterTable
ALTER TABLE "tax_scheme_versions" ALTER COLUMN "updated_at" DROP DEFAULT;

-- AlterTable
ALTER TABLE "template_posting_roles" ALTER COLUMN "created_at" SET DATA TYPE TIMESTAMP(3),
ALTER COLUMN "updated_at" SET DATA TYPE TIMESTAMP(3);

-- AlterTable
ALTER TABLE "trade_credit_buyer_prefs" ALTER COLUMN "updated_at" DROP DEFAULT;

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "session_version" INTEGER NOT NULL DEFAULT 0;

-- DropEnum
DROP TYPE "CreditTier";

-- CreateTable
CREATE TABLE "industry_stock_check_logs" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "organization_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "sku" TEXT NOT NULL,
    "warehouse_id" UUID,
    "system_qty" DECIMAL(19,4) NOT NULL,
    "actual_qty" DECIMAL(19,4) NOT NULL,
    "variance" DECIMAL(19,4) NOT NULL,
    "checked_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "industry_stock_check_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "industry_replenishment_suggestions" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "organization_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "sku" TEXT NOT NULL,
    "warehouse_id" UUID,
    "current_qty" DECIMAL(19,4) NOT NULL,
    "suggested_qty" DECIMAL(19,4) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "industry_replenishment_suggestions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "industry_supplier_invoice_matches" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "organization_id" UUID NOT NULL,
    "invoice_ref" TEXT NOT NULL,
    "purchase_transaction_id" UUID,
    "counterparty_id" UUID,
    "match_status" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "industry_supplier_invoice_matches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "industry_tariff_rules" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "organization_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "zone_from" TEXT,
    "zone_to" TEXT,
    "base_rate" DECIMAL(19,4) NOT NULL,
    "per_kg_rate" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "currency" TEXT NOT NULL DEFAULT 'AZN',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "industry_tariff_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "industry_cod_settlements" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "organization_id" UUID NOT NULL,
    "shipment_ref" TEXT NOT NULL,
    "total_cod" DECIMAL(19,4) NOT NULL,
    "driver_share" DECIMAL(19,4) NOT NULL,
    "hub_share" DECIMAL(19,4) NOT NULL,
    "client_share" DECIMAL(19,4) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'SETTLED',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "industry_cod_settlements_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "industry_stock_check_logs_organization_id_checked_at_idx" ON "industry_stock_check_logs"("organization_id", "checked_at");

-- CreateIndex
CREATE INDEX "industry_replenishment_suggestions_organization_id_status_idx" ON "industry_replenishment_suggestions"("organization_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "industry_replenishment_org_product_uidx" ON "industry_replenishment_suggestions"("organization_id", "product_id");

-- CreateIndex
CREATE INDEX "industry_supplier_invoice_matches_organization_id_invoice_r_idx" ON "industry_supplier_invoice_matches"("organization_id", "invoice_ref");

-- CreateIndex
CREATE INDEX "industry_tariff_rules_organization_id_active_idx" ON "industry_tariff_rules"("organization_id", "active");

-- CreateIndex
CREATE INDEX "industry_cod_settlements_organization_id_shipment_ref_idx" ON "industry_cod_settlements"("organization_id", "shipment_ref");

-- CreateIndex
CREATE INDEX "per_diem_norms_organization_id_idx" ON "per_diem_norms"("organization_id");

-- CreateIndex
CREATE INDEX "vacation_seniority_rules_organization_id_idx" ON "vacation_seniority_rules"("organization_id");

-- RenameForeignKey
ALTER TABLE "trade_credit_buyer_prefs" RENAME CONSTRAINT "trade_credit_buyer_prefs_cp_fkey" TO "trade_credit_buyer_prefs_counterparty_id_fkey";

-- RenameForeignKey
ALTER TABLE "trade_credit_buyer_prefs" RENAME CONSTRAINT "trade_credit_buyer_prefs_org_fkey" TO "trade_credit_buyer_prefs_organization_id_fkey";

-- RenameForeignKey
ALTER TABLE "trade_credit_enrichment_runs" RENAME CONSTRAINT "trade_credit_enrichment_runs_cp_fkey" TO "trade_credit_enrichment_runs_counterparty_id_fkey";

-- RenameForeignKey
ALTER TABLE "trade_credit_enrichment_runs" RENAME CONSTRAINT "trade_credit_enrichment_runs_org_fkey" TO "trade_credit_enrichment_runs_organization_id_fkey";

-- RenameForeignKey
ALTER TABLE "trade_credit_factor_leads" RENAME CONSTRAINT "trade_credit_factor_leads_cp_fkey" TO "trade_credit_factor_leads_counterparty_id_fkey";

-- RenameForeignKey
ALTER TABLE "trade_credit_factor_leads" RENAME CONSTRAINT "trade_credit_factor_leads_org_fkey" TO "trade_credit_factor_leads_organization_id_fkey";

-- RenameForeignKey
ALTER TABLE "trade_credit_limit_decisions" RENAME CONSTRAINT "trade_credit_limit_decisions_cp_fkey" TO "trade_credit_limit_decisions_counterparty_id_fkey";

-- RenameForeignKey
ALTER TABLE "trade_credit_limit_decisions" RENAME CONSTRAINT "trade_credit_limit_decisions_facility_fkey" TO "trade_credit_limit_decisions_facility_id_fkey";

-- RenameForeignKey
ALTER TABLE "trade_credit_limit_decisions" RENAME CONSTRAINT "trade_credit_limit_decisions_org_fkey" TO "trade_credit_limit_decisions_organization_id_fkey";

-- AddForeignKey
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_accounting_book_id_fkey" FOREIGN KEY ("accounting_book_id") REFERENCES "accounting_books"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- RenameIndex
ALTER INDEX "cash_order_subtypes_organization_id_direction_active_sort_order" RENAME TO "cash_order_subtypes_organization_id_direction_active_sort_o_idx";

-- RenameIndex
ALTER INDEX "contract_amendments_contract_idx" RENAME TO "contract_amendments_contract_id_idx";

-- RenameIndex
ALTER INDEX "contract_amendments_org_number_key" RENAME TO "contract_amendments_organization_id_number_key";

-- RenameIndex
ALTER INDEX "contract_amendments_org_status_idx" RENAME TO "contract_amendments_organization_id_status_idx";

-- RenameIndex
ALTER INDEX "counterparty_card_requests_organization_id_tax_id_blind_index_k" RENAME TO "counterparty_card_requests_organization_id_tax_id_blind_ind_key";

-- RenameIndex
ALTER INDEX "fixed_asset_tax_depreciation_months_fixed_asset_id_year_month_k" RENAME TO "fixed_asset_tax_depreciation_months_fixed_asset_id_year_mon_key";

-- RenameIndex
ALTER INDEX "fixed_asset_tax_depreciation_months_organization_id_year_month_" RENAME TO "fixed_asset_tax_depreciation_months_organization_id_year_mo_idx";

-- RenameIndex
ALTER INDEX "intangible_amortization_months_intangible_asset_id_year_month_k" RENAME TO "intangible_amortization_months_intangible_asset_id_year_mon_key";

-- RenameIndex
ALTER INDEX "ledger_mapping_lines_mapping_set_id_source_account_id_sort_orde" RENAME TO "ledger_mapping_lines_mapping_set_id_source_account_id_sort__key";

-- RenameIndex
ALTER INDEX "migration_draft_batches_org_idx" RENAME TO "migration_draft_batches_organization_id_idx";

-- RenameIndex
ALTER INDEX "migration_draft_lines_batch_idx" RENAME TO "migration_draft_lines_batch_id_idx";

-- RenameIndex
ALTER INDEX "migration_draft_lines_org_idx" RENAME TO "migration_draft_lines_organization_id_idx";

-- RenameIndex
ALTER INDEX "network_documents_recipient_organization_id_status_created_at_i" RENAME TO "network_documents_recipient_organization_id_status_created__idx";

-- RenameIndex
ALTER INDEX "pay_application_lines_payapp_idx" RENAME TO "pay_application_lines_pay_application_id_idx";

-- RenameIndex
ALTER INDEX "pay_applications_contract_idx" RENAME TO "pay_applications_contract_id_idx";

-- RenameIndex
ALTER INDEX "pay_applications_org_number_key" RENAME TO "pay_applications_organization_id_number_key";

-- RenameIndex
ALTER INDEX "pay_applications_org_status_idx" RENAME TO "pay_applications_organization_id_status_idx";

-- RenameIndex
ALTER INDEX "payroll_advance_holds_org_period_idx" RENAME TO "payroll_advance_holds_organization_id_year_month_applied_at_idx";

-- RenameIndex
ALTER INDEX "satellite_events_processed_organization_id_event_type_processed" RENAME TO "satellite_events_processed_organization_id_event_type_proce_idx";

-- RenameIndex
ALTER INDEX "satellite_qty_line_parks_organization_id_status_external_sku_id" RENAME TO "satellite_qty_line_parks_organization_id_status_external_sk_idx";

-- RenameIndex
ALTER INDEX "saved_list_views_organization_id_user_id_grid_key_is_default_id" RENAME TO "saved_list_views_organization_id_user_id_grid_key_is_defaul_idx";

-- RenameIndex
ALTER INDEX "supplier_scorecards_organization_id_counterparty_id_created_at_" RENAME TO "supplier_scorecards_organization_id_counterparty_id_created_idx";

-- RenameIndex
ALTER INDEX "trade_credit_buyer_meter_snapshots_organization_id_period_key_k" RENAME TO "trade_credit_buyer_meter_snapshots_organization_id_period_k_key";

-- RenameIndex
ALTER INDEX "trade_credit_buyer_prefs_org_cp_uidx" RENAME TO "trade_credit_buyer_prefs_organization_id_counterparty_id_key";

-- RenameIndex
ALTER INDEX "trade_credit_enrichment_runs_org_cp_idx" RENAME TO "trade_credit_enrichment_runs_organization_id_counterparty_i_idx";

-- RenameIndex
ALTER INDEX "trade_credit_enrichment_runs_org_created_idx" RENAME TO "trade_credit_enrichment_runs_organization_id_created_at_idx";

-- RenameIndex
ALTER INDEX "trade_credit_factor_leads_org_created_idx" RENAME TO "trade_credit_factor_leads_organization_id_created_at_idx";

-- RenameIndex
ALTER INDEX "trade_credit_limit_decisions_org_cp_idx" RENAME TO "trade_credit_limit_decisions_organization_id_counterparty_i_idx";

-- RenameIndex
ALTER INDEX "trade_credit_limit_decisions_org_decided_idx" RENAME TO "trade_credit_limit_decisions_organization_id_decided_at_idx";
