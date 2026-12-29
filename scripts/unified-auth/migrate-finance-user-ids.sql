-- erafinance: align users.id to orchestrator User.id (email join)
-- Database: erafinance (Finance core)
-- Fill _finance_email_orch_map from orchestrator export before running.
-- After apply: all refresh tokens invalid — users must sign in again.
-- Columns covered (~83):
-- absences.deleted_by_user_id
-- access_requests.decided_by_user_id
-- access_requests.deleted_by_user_id
-- account_mappings.deleted_by_user_id
-- accounts.deleted_by_user_id
-- advance_reports.deleted_by_user_id
-- approval_requests.requested_by_user_id
-- approval_steps.approver_user_id
-- audit_engagement_invites.invitee_user_id
-- audit_engagement_invites.inviter_user_id
-- audit_engagements.created_by_user_id
-- audit_log_archives.user_id
-- audit_logs.user_id
-- audit_samples.created_by_user_id
-- bank_payment_drafts.deleted_by_user_id
-- cash_desks.deleted_by_user_id
-- cash_flow_items.deleted_by_user_id
-- council_verdicts.requested_by_user_id
-- counterparties.deleted_by_user_id
-- counterparty_bank_accounts.deleted_by_user_id
-- customs_declarations.deleted_by_user_id
-- departments.deleted_by_user_id
-- early_access_events.user_id
-- early_access_signups.user_id
-- emas_contract_events.submitted_by_user_id
-- employee_documents.uploaded_by_user_id
-- employees.deleted_by_user_id
-- employees.user_id
-- entity_activities.actor_user_id
-- entity_comment_mentions.mentioned_user_id
-- entity_comments.author_user_id
-- entity_comments.deleted_by_user_id
-- fiscal_year_closes.closed_by_user_id
-- fixed_asset_depreciation_months.deleted_by_user_id
-- fixed_assets.deleted_by_user_id
-- ifrs_mapping_rules.deleted_by_user_id
-- intangible_amortization_months.deleted_by_user_id
-- intangible_assets.deleted_by_user_id
-- integration_sync_runs.triggered_by_user_id
-- inventory_adjustment_lines.deleted_by_user_id
-- inventory_adjustments.deleted_by_user_id
-- inventory_audit_lines.deleted_by_user_id
-- inventory_audits.deleted_by_user_id
-- invoice_items.deleted_by_user_id
-- invoice_payments.deleted_by_user_id
-- invoices.deleted_by_user_id
-- job_positions.deleted_by_user_id
-- ledger_mapping_sets.published_by_user_id
-- migration_draft_batches.uploaded_by_user_id
-- migration_upload_logs.uploaded_by_user_id
-- notifications.deleted_by_user_id
-- notifications.user_id
-- ocr_jobs.triggered_by_user_id
-- organization_bank_accounts.deleted_by_user_id
-- organization_data_snapshots.triggered_by_user_id
-- organization_invites.deleted_by_user_id
-- organization_invites.invited_by_user_id
-- organization_memberships.deleted_by_user_id
-- organization_memberships.user_id
-- organizations.owner_id
-- ownership_disputes.claimant_user_id
-- ownership_disputes.incumbent_user_id
-- partners.owner_user_id
-- payroll_runs.deleted_by_user_id
-- payroll_slips.deleted_by_user_id
-- product_recipe_byproducts.deleted_by_user_id
-- product_recipe_lines.deleted_by_user_id
-- product_recipes.deleted_by_user_id
-- products.deleted_by_user_id
-- purchase_request_approvals.approver_user_id
-- purchase_requests.requester_user_id
-- salary_registries.deleted_by_user_id
-- saved_list_views.user_id
-- stock_items.deleted_by_user_id
-- subscription_invoices.user_id
-- supplier_ratings.rated_by_user_id
-- tax_declaration_exports.deleted_by_user_id
-- timesheet_entries.deleted_by_user_id
-- timesheets.deleted_by_user_id
-- trade_credit_enrichment_runs.created_by_user_id
-- trade_credit_grants.issued_by_user_id
-- warehouse_bins.deleted_by_user_id
-- warehouses.deleted_by_user_id

BEGIN;

CREATE TABLE IF NOT EXISTS _auth_user_id_map (
  old_id text PRIMARY KEY,
  new_id uuid NOT NULL,
  orch_user_id uuid NOT NULL,
  migrated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TEMP TABLE _finance_email_orch_map (
  email text PRIMARY KEY,
  orch_user_id uuid NOT NULL
);

-- PLACEHOLDER: replace with orchestrator CSV (lowercase email, orch User.id uuid)
INSERT INTO _finance_email_orch_map (email, orch_user_id) VALUES
  ('CHANGE_ME@example.com', '00000000-0000-4000-8000-000000000001'::uuid);

INSERT INTO _auth_user_id_map (old_id, new_id, orch_user_id)
SELECT u.id::text, m.orch_user_id, m.orch_user_id
FROM users u
JOIN _finance_email_orch_map m ON lower(trim(u.email)) = lower(trim(m.email))
WHERE u.id IS DISTINCT FROM m.orch_user_id
ON CONFLICT (old_id) DO NOTHING;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM _auth_user_id_map map
    JOIN users u ON u.id = map.new_id AND u.id::text <> map.old_id
  ) THEN
    RAISE EXCEPTION 'finance_auth_user_id_migration_conflict';
  END IF;
END $$;

UPDATE organizations t SET owner_id = m.new_id FROM _auth_user_id_map m WHERE t.owner_id::text = m.old_id;
UPDATE organization_bank_accounts t SET deleted_by_user_id = m.new_id FROM _auth_user_id_map m WHERE t.deleted_by_user_id::text = m.old_id;
UPDATE organization_memberships t SET deleted_by_user_id = m.new_id FROM _auth_user_id_map m WHERE t.deleted_by_user_id::text = m.old_id;
UPDATE access_requests t SET decided_by_user_id = m.new_id FROM _auth_user_id_map m WHERE t.decided_by_user_id::text = m.old_id;
UPDATE access_requests t SET deleted_by_user_id = m.new_id FROM _auth_user_id_map m WHERE t.deleted_by_user_id::text = m.old_id;
UPDATE organization_invites t SET invited_by_user_id = m.new_id FROM _auth_user_id_map m WHERE t.invited_by_user_id::text = m.old_id;
UPDATE organization_invites t SET deleted_by_user_id = m.new_id FROM _auth_user_id_map m WHERE t.deleted_by_user_id::text = m.old_id;
UPDATE departments t SET deleted_by_user_id = m.new_id FROM _auth_user_id_map m WHERE t.deleted_by_user_id::text = m.old_id;
UPDATE job_positions t SET deleted_by_user_id = m.new_id FROM _auth_user_id_map m WHERE t.deleted_by_user_id::text = m.old_id;
UPDATE partners t SET owner_user_id = m.new_id FROM _auth_user_id_map m WHERE t.owner_user_id::text = m.old_id;
UPDATE inventory_audits t SET deleted_by_user_id = m.new_id FROM _auth_user_id_map m WHERE t.deleted_by_user_id::text = m.old_id;
UPDATE warehouses t SET deleted_by_user_id = m.new_id FROM _auth_user_id_map m WHERE t.deleted_by_user_id::text = m.old_id;
UPDATE stock_items t SET deleted_by_user_id = m.new_id FROM _auth_user_id_map m WHERE t.deleted_by_user_id::text = m.old_id;
UPDATE warehouse_bins t SET deleted_by_user_id = m.new_id FROM _auth_user_id_map m WHERE t.deleted_by_user_id::text = m.old_id;
UPDATE employees t SET user_id = m.new_id FROM _auth_user_id_map m WHERE t.user_id::text = m.old_id;
UPDATE employees t SET deleted_by_user_id = m.new_id FROM _auth_user_id_map m WHERE t.deleted_by_user_id::text = m.old_id;
UPDATE payroll_runs t SET deleted_by_user_id = m.new_id FROM _auth_user_id_map m WHERE t.deleted_by_user_id::text = m.old_id;
UPDATE salary_registries t SET deleted_by_user_id = m.new_id FROM _auth_user_id_map m WHERE t.deleted_by_user_id::text = m.old_id;
UPDATE bank_payment_drafts t SET deleted_by_user_id = m.new_id FROM _auth_user_id_map m WHERE t.deleted_by_user_id::text = m.old_id;
UPDATE payroll_slips t SET deleted_by_user_id = m.new_id FROM _auth_user_id_map m WHERE t.deleted_by_user_id::text = m.old_id;
UPDATE absences t SET deleted_by_user_id = m.new_id FROM _auth_user_id_map m WHERE t.deleted_by_user_id::text = m.old_id;
UPDATE timesheets t SET deleted_by_user_id = m.new_id FROM _auth_user_id_map m WHERE t.deleted_by_user_id::text = m.old_id;
UPDATE timesheet_entries t SET deleted_by_user_id = m.new_id FROM _auth_user_id_map m WHERE t.deleted_by_user_id::text = m.old_id;
UPDATE notifications t SET deleted_by_user_id = m.new_id FROM _auth_user_id_map m WHERE t.deleted_by_user_id::text = m.old_id;
UPDATE entity_activities t SET actor_user_id = m.new_id FROM _auth_user_id_map m WHERE t.actor_user_id::text = m.old_id;
UPDATE entity_comments t SET author_user_id = m.new_id FROM _auth_user_id_map m WHERE t.author_user_id::text = m.old_id;
UPDATE entity_comments t SET deleted_by_user_id = m.new_id FROM _auth_user_id_map m WHERE t.deleted_by_user_id::text = m.old_id;
UPDATE audit_samples t SET created_by_user_id = m.new_id FROM _auth_user_id_map m WHERE t.created_by_user_id::text = m.old_id;
UPDATE audit_engagements t SET created_by_user_id = m.new_id FROM _auth_user_id_map m WHERE t.created_by_user_id::text = m.old_id;
UPDATE audit_engagement_invites t SET inviter_user_id = m.new_id FROM _auth_user_id_map m WHERE t.inviter_user_id::text = m.old_id;
UPDATE audit_engagement_invites t SET invitee_user_id = m.new_id FROM _auth_user_id_map m WHERE t.invitee_user_id::text = m.old_id;
UPDATE entity_comment_mentions t SET mentioned_user_id = m.new_id FROM _auth_user_id_map m WHERE t.mentioned_user_id::text = m.old_id;
UPDATE approval_requests t SET requested_by_user_id = m.new_id FROM _auth_user_id_map m WHERE t.requested_by_user_id::text = m.old_id;
UPDATE approval_steps t SET approver_user_id = m.new_id FROM _auth_user_id_map m WHERE t.approver_user_id::text = m.old_id;
UPDATE purchase_requests t SET requester_user_id = m.new_id FROM _auth_user_id_map m WHERE t.requester_user_id::text = m.old_id;
UPDATE purchase_request_approvals t SET approver_user_id = m.new_id FROM _auth_user_id_map m WHERE t.approver_user_id::text = m.old_id;
UPDATE supplier_ratings t SET rated_by_user_id = m.new_id FROM _auth_user_id_map m WHERE t.rated_by_user_id::text = m.old_id;
UPDATE employee_documents t SET uploaded_by_user_id = m.new_id FROM _auth_user_id_map m WHERE t.uploaded_by_user_id::text = m.old_id;
UPDATE accounts t SET deleted_by_user_id = m.new_id FROM _auth_user_id_map m WHERE t.deleted_by_user_id::text = m.old_id;
UPDATE ledger_mapping_sets t SET published_by_user_id = m.new_id FROM _auth_user_id_map m WHERE t.published_by_user_id::text = m.old_id;
UPDATE account_mappings t SET deleted_by_user_id = m.new_id FROM _auth_user_id_map m WHERE t.deleted_by_user_id::text = m.old_id;
UPDATE ifrs_mapping_rules t SET deleted_by_user_id = m.new_id FROM _auth_user_id_map m WHERE t.deleted_by_user_id::text = m.old_id;
UPDATE counterparties t SET deleted_by_user_id = m.new_id FROM _auth_user_id_map m WHERE t.deleted_by_user_id::text = m.old_id;
UPDATE trade_credit_grants t SET issued_by_user_id = m.new_id FROM _auth_user_id_map m WHERE t.issued_by_user_id::text = m.old_id;
UPDATE trade_credit_enrichment_runs t SET created_by_user_id = m.new_id FROM _auth_user_id_map m WHERE t.created_by_user_id::text = m.old_id;
UPDATE counterparty_bank_accounts t SET deleted_by_user_id = m.new_id FROM _auth_user_id_map m WHERE t.deleted_by_user_id::text = m.old_id;
UPDATE products t SET deleted_by_user_id = m.new_id FROM _auth_user_id_map m WHERE t.deleted_by_user_id::text = m.old_id;
UPDATE product_recipes t SET deleted_by_user_id = m.new_id FROM _auth_user_id_map m WHERE t.deleted_by_user_id::text = m.old_id;
UPDATE product_recipe_lines t SET deleted_by_user_id = m.new_id FROM _auth_user_id_map m WHERE t.deleted_by_user_id::text = m.old_id;
UPDATE product_recipe_byproducts t SET deleted_by_user_id = m.new_id FROM _auth_user_id_map m WHERE t.deleted_by_user_id::text = m.old_id;
UPDATE fixed_assets t SET deleted_by_user_id = m.new_id FROM _auth_user_id_map m WHERE t.deleted_by_user_id::text = m.old_id;
UPDATE intangible_assets t SET deleted_by_user_id = m.new_id FROM _auth_user_id_map m WHERE t.deleted_by_user_id::text = m.old_id;
UPDATE intangible_amortization_months t SET deleted_by_user_id = m.new_id FROM _auth_user_id_map m WHERE t.deleted_by_user_id::text = m.old_id;
UPDATE fixed_asset_depreciation_months t SET deleted_by_user_id = m.new_id FROM _auth_user_id_map m WHERE t.deleted_by_user_id::text = m.old_id;
UPDATE emas_contract_events t SET submitted_by_user_id = m.new_id FROM _auth_user_id_map m WHERE t.submitted_by_user_id::text = m.old_id;
UPDATE fiscal_year_closes t SET closed_by_user_id = m.new_id FROM _auth_user_id_map m WHERE t.closed_by_user_id::text = m.old_id;
UPDATE invoices t SET deleted_by_user_id = m.new_id FROM _auth_user_id_map m WHERE t.deleted_by_user_id::text = m.old_id;
UPDATE integration_sync_runs t SET triggered_by_user_id = m.new_id FROM _auth_user_id_map m WHERE t.triggered_by_user_id::text = m.old_id;
UPDATE ocr_jobs t SET triggered_by_user_id = m.new_id FROM _auth_user_id_map m WHERE t.triggered_by_user_id::text = m.old_id;
UPDATE customs_declarations t SET deleted_by_user_id = m.new_id FROM _auth_user_id_map m WHERE t.deleted_by_user_id::text = m.old_id;
UPDATE tax_declaration_exports t SET deleted_by_user_id = m.new_id FROM _auth_user_id_map m WHERE t.deleted_by_user_id::text = m.old_id;
UPDATE invoice_payments t SET deleted_by_user_id = m.new_id FROM _auth_user_id_map m WHERE t.deleted_by_user_id::text = m.old_id;
UPDATE advance_reports t SET deleted_by_user_id = m.new_id FROM _auth_user_id_map m WHERE t.deleted_by_user_id::text = m.old_id;
UPDATE invoice_items t SET deleted_by_user_id = m.new_id FROM _auth_user_id_map m WHERE t.deleted_by_user_id::text = m.old_id;
UPDATE audit_log_archives t SET user_id = m.new_id FROM _auth_user_id_map m WHERE t.user_id::text = m.old_id;
UPDATE council_verdicts t SET requested_by_user_id = m.new_id FROM _auth_user_id_map m WHERE t.requested_by_user_id::text = m.old_id;
UPDATE cash_desks t SET deleted_by_user_id = m.new_id FROM _auth_user_id_map m WHERE t.deleted_by_user_id::text = m.old_id;
UPDATE cash_flow_items t SET deleted_by_user_id = m.new_id FROM _auth_user_id_map m WHERE t.deleted_by_user_id::text = m.old_id;
UPDATE inventory_audit_lines t SET deleted_by_user_id = m.new_id FROM _auth_user_id_map m WHERE t.deleted_by_user_id::text = m.old_id;
UPDATE inventory_adjustments t SET deleted_by_user_id = m.new_id FROM _auth_user_id_map m WHERE t.deleted_by_user_id::text = m.old_id;
UPDATE inventory_adjustment_lines t SET deleted_by_user_id = m.new_id FROM _auth_user_id_map m WHERE t.deleted_by_user_id::text = m.old_id;
UPDATE ownership_disputes t SET claimant_user_id = m.new_id FROM _auth_user_id_map m WHERE t.claimant_user_id::text = m.old_id;
UPDATE ownership_disputes t SET incumbent_user_id = m.new_id FROM _auth_user_id_map m WHERE t.incumbent_user_id::text = m.old_id;
UPDATE migration_draft_batches t SET uploaded_by_user_id = m.new_id FROM _auth_user_id_map m WHERE t.uploaded_by_user_id::text = m.old_id;
UPDATE migration_upload_logs t SET uploaded_by_user_id = m.new_id FROM _auth_user_id_map m WHERE t.uploaded_by_user_id::text = m.old_id;

UPDATE subscription_invoices t SET user_id = m.new_id FROM _auth_user_id_map m WHERE t.user_id::text = m.old_id;
UPDATE organization_memberships t SET user_id = m.new_id FROM _auth_user_id_map m WHERE t.user_id::text = m.old_id;
UPDATE notifications t SET user_id = m.new_id FROM _auth_user_id_map m WHERE t.user_id::text = m.old_id;
UPDATE early_access_events t SET user_id = m.new_id FROM _auth_user_id_map m WHERE t.user_id::text = m.old_id;
UPDATE early_access_signups t SET user_id = m.new_id FROM _auth_user_id_map m WHERE t.user_id::text = m.old_id;
UPDATE saved_list_views t SET user_id = m.new_id FROM _auth_user_id_map m WHERE t.user_id::text = m.old_id;
UPDATE audit_logs t SET user_id = m.new_id FROM _auth_user_id_map m WHERE t.user_id::text = m.old_id;
UPDATE organization_data_snapshots t SET triggered_by_user_id = m.new_id FROM _auth_user_id_map m WHERE t.triggered_by_user_id::text = m.old_id;

UPDATE users u SET id = m.new_id FROM _auth_user_id_map m WHERE u.id::text = m.old_id;

SELECT COUNT(*) AS remaining_id_email_mismatch
FROM users u
JOIN _finance_email_orch_map m ON lower(trim(u.email)) = lower(trim(m.email))
WHERE u.id IS DISTINCT FROM m.orch_user_id;

COMMIT;
