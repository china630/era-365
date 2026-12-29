-- erafinance dry-run counts (read-only). Connect: erafinance
SELECT 'users_pk_mismatch' AS metric, COUNT(*)::bigint AS row_count FROM users u WHERE u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text
UNION ALL
SELECT 'organizations.owner_id' AS metric, COUNT(*)::bigint AS row_count FROM organizations t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.owner_id::text = u.id::text
UNION ALL
SELECT 'organization_bank_accounts.deleted_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM organization_bank_accounts t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.deleted_by_user_id::text = u.id::text
UNION ALL
SELECT 'organization_memberships.deleted_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM organization_memberships t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.deleted_by_user_id::text = u.id::text
UNION ALL
SELECT 'access_requests.decided_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM access_requests t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.decided_by_user_id::text = u.id::text
UNION ALL
SELECT 'access_requests.deleted_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM access_requests t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.deleted_by_user_id::text = u.id::text
UNION ALL
SELECT 'organization_invites.invited_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM organization_invites t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.invited_by_user_id::text = u.id::text
UNION ALL
SELECT 'organization_invites.deleted_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM organization_invites t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.deleted_by_user_id::text = u.id::text
UNION ALL
SELECT 'departments.deleted_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM departments t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.deleted_by_user_id::text = u.id::text
UNION ALL
SELECT 'job_positions.deleted_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM job_positions t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.deleted_by_user_id::text = u.id::text
UNION ALL
SELECT 'partners.owner_user_id' AS metric, COUNT(*)::bigint AS row_count FROM partners t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.owner_user_id::text = u.id::text
UNION ALL
SELECT 'inventory_audits.deleted_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM inventory_audits t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.deleted_by_user_id::text = u.id::text
UNION ALL
SELECT 'warehouses.deleted_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM warehouses t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.deleted_by_user_id::text = u.id::text
UNION ALL
SELECT 'stock_items.deleted_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM stock_items t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.deleted_by_user_id::text = u.id::text
UNION ALL
SELECT 'warehouse_bins.deleted_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM warehouse_bins t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.deleted_by_user_id::text = u.id::text
UNION ALL
SELECT 'employees.user_id' AS metric, COUNT(*)::bigint AS row_count FROM employees t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.user_id::text = u.id::text
UNION ALL
SELECT 'employees.deleted_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM employees t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.deleted_by_user_id::text = u.id::text
UNION ALL
SELECT 'payroll_runs.deleted_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM payroll_runs t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.deleted_by_user_id::text = u.id::text
UNION ALL
SELECT 'salary_registries.deleted_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM salary_registries t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.deleted_by_user_id::text = u.id::text
UNION ALL
SELECT 'bank_payment_drafts.deleted_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM bank_payment_drafts t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.deleted_by_user_id::text = u.id::text
UNION ALL
SELECT 'payroll_slips.deleted_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM payroll_slips t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.deleted_by_user_id::text = u.id::text
UNION ALL
SELECT 'absences.deleted_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM absences t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.deleted_by_user_id::text = u.id::text
UNION ALL
SELECT 'timesheets.deleted_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM timesheets t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.deleted_by_user_id::text = u.id::text
UNION ALL
SELECT 'timesheet_entries.deleted_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM timesheet_entries t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.deleted_by_user_id::text = u.id::text
UNION ALL
SELECT 'notifications.deleted_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM notifications t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.deleted_by_user_id::text = u.id::text
UNION ALL
SELECT 'entity_activities.actor_user_id' AS metric, COUNT(*)::bigint AS row_count FROM entity_activities t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.actor_user_id::text = u.id::text
UNION ALL
SELECT 'entity_comments.author_user_id' AS metric, COUNT(*)::bigint AS row_count FROM entity_comments t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.author_user_id::text = u.id::text
UNION ALL
SELECT 'entity_comments.deleted_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM entity_comments t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.deleted_by_user_id::text = u.id::text
UNION ALL
SELECT 'audit_samples.created_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM audit_samples t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.created_by_user_id::text = u.id::text
UNION ALL
SELECT 'audit_engagements.created_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM audit_engagements t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.created_by_user_id::text = u.id::text
UNION ALL
SELECT 'audit_engagement_invites.inviter_user_id' AS metric, COUNT(*)::bigint AS row_count FROM audit_engagement_invites t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.inviter_user_id::text = u.id::text
UNION ALL
SELECT 'audit_engagement_invites.invitee_user_id' AS metric, COUNT(*)::bigint AS row_count FROM audit_engagement_invites t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.invitee_user_id::text = u.id::text
UNION ALL
SELECT 'entity_comment_mentions.mentioned_user_id' AS metric, COUNT(*)::bigint AS row_count FROM entity_comment_mentions t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.mentioned_user_id::text = u.id::text
UNION ALL
SELECT 'approval_requests.requested_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM approval_requests t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.requested_by_user_id::text = u.id::text
UNION ALL
SELECT 'approval_steps.approver_user_id' AS metric, COUNT(*)::bigint AS row_count FROM approval_steps t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.approver_user_id::text = u.id::text
UNION ALL
SELECT 'purchase_requests.requester_user_id' AS metric, COUNT(*)::bigint AS row_count FROM purchase_requests t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.requester_user_id::text = u.id::text
UNION ALL
SELECT 'purchase_request_approvals.approver_user_id' AS metric, COUNT(*)::bigint AS row_count FROM purchase_request_approvals t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.approver_user_id::text = u.id::text
UNION ALL
SELECT 'supplier_ratings.rated_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM supplier_ratings t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.rated_by_user_id::text = u.id::text
UNION ALL
SELECT 'employee_documents.uploaded_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM employee_documents t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.uploaded_by_user_id::text = u.id::text
UNION ALL
SELECT 'accounts.deleted_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM accounts t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.deleted_by_user_id::text = u.id::text
UNION ALL
SELECT 'ledger_mapping_sets.published_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM ledger_mapping_sets t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.published_by_user_id::text = u.id::text
UNION ALL
SELECT 'account_mappings.deleted_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM account_mappings t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.deleted_by_user_id::text = u.id::text
UNION ALL
SELECT 'ifrs_mapping_rules.deleted_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM ifrs_mapping_rules t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.deleted_by_user_id::text = u.id::text
UNION ALL
SELECT 'counterparties.deleted_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM counterparties t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.deleted_by_user_id::text = u.id::text
UNION ALL
SELECT 'trade_credit_grants.issued_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM trade_credit_grants t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.issued_by_user_id::text = u.id::text
UNION ALL
SELECT 'trade_credit_enrichment_runs.created_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM trade_credit_enrichment_runs t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.created_by_user_id::text = u.id::text
UNION ALL
SELECT 'counterparty_bank_accounts.deleted_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM counterparty_bank_accounts t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.deleted_by_user_id::text = u.id::text
UNION ALL
SELECT 'products.deleted_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM products t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.deleted_by_user_id::text = u.id::text
UNION ALL
SELECT 'product_recipes.deleted_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM product_recipes t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.deleted_by_user_id::text = u.id::text
UNION ALL
SELECT 'product_recipe_lines.deleted_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM product_recipe_lines t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.deleted_by_user_id::text = u.id::text
UNION ALL
SELECT 'product_recipe_byproducts.deleted_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM product_recipe_byproducts t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.deleted_by_user_id::text = u.id::text
UNION ALL
SELECT 'fixed_assets.deleted_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM fixed_assets t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.deleted_by_user_id::text = u.id::text
UNION ALL
SELECT 'intangible_assets.deleted_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM intangible_assets t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.deleted_by_user_id::text = u.id::text
UNION ALL
SELECT 'intangible_amortization_months.deleted_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM intangible_amortization_months t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.deleted_by_user_id::text = u.id::text
UNION ALL
SELECT 'fixed_asset_depreciation_months.deleted_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM fixed_asset_depreciation_months t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.deleted_by_user_id::text = u.id::text
UNION ALL
SELECT 'emas_contract_events.submitted_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM emas_contract_events t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.submitted_by_user_id::text = u.id::text
UNION ALL
SELECT 'fiscal_year_closes.closed_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM fiscal_year_closes t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.closed_by_user_id::text = u.id::text
UNION ALL
SELECT 'invoices.deleted_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM invoices t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.deleted_by_user_id::text = u.id::text
UNION ALL
SELECT 'integration_sync_runs.triggered_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM integration_sync_runs t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.triggered_by_user_id::text = u.id::text
UNION ALL
SELECT 'ocr_jobs.triggered_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM ocr_jobs t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.triggered_by_user_id::text = u.id::text
UNION ALL
SELECT 'customs_declarations.deleted_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM customs_declarations t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.deleted_by_user_id::text = u.id::text
UNION ALL
SELECT 'tax_declaration_exports.deleted_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM tax_declaration_exports t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.deleted_by_user_id::text = u.id::text
UNION ALL
SELECT 'invoice_payments.deleted_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM invoice_payments t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.deleted_by_user_id::text = u.id::text
UNION ALL
SELECT 'advance_reports.deleted_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM advance_reports t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.deleted_by_user_id::text = u.id::text
UNION ALL
SELECT 'invoice_items.deleted_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM invoice_items t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.deleted_by_user_id::text = u.id::text
UNION ALL
SELECT 'audit_log_archives.user_id' AS metric, COUNT(*)::bigint AS row_count FROM audit_log_archives t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.user_id::text = u.id::text
UNION ALL
SELECT 'council_verdicts.requested_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM council_verdicts t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.requested_by_user_id::text = u.id::text
UNION ALL
SELECT 'cash_desks.deleted_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM cash_desks t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.deleted_by_user_id::text = u.id::text
UNION ALL
SELECT 'cash_flow_items.deleted_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM cash_flow_items t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.deleted_by_user_id::text = u.id::text
UNION ALL
SELECT 'inventory_audit_lines.deleted_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM inventory_audit_lines t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.deleted_by_user_id::text = u.id::text
UNION ALL
SELECT 'inventory_adjustments.deleted_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM inventory_adjustments t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.deleted_by_user_id::text = u.id::text
UNION ALL
SELECT 'inventory_adjustment_lines.deleted_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM inventory_adjustment_lines t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.deleted_by_user_id::text = u.id::text
UNION ALL
SELECT 'ownership_disputes.claimant_user_id' AS metric, COUNT(*)::bigint AS row_count FROM ownership_disputes t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.claimant_user_id::text = u.id::text
UNION ALL
SELECT 'ownership_disputes.incumbent_user_id' AS metric, COUNT(*)::bigint AS row_count FROM ownership_disputes t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.incumbent_user_id::text = u.id::text
UNION ALL
SELECT 'migration_draft_batches.uploaded_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM migration_draft_batches t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.uploaded_by_user_id::text = u.id::text
UNION ALL
SELECT 'migration_upload_logs.uploaded_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM migration_upload_logs t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.uploaded_by_user_id::text = u.id::text
UNION ALL
SELECT 'subscription_invoices.user_id' AS metric, COUNT(*)::bigint AS row_count FROM subscription_invoices t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.user_id::text = u.id::text
UNION ALL
SELECT 'organization_memberships.user_id' AS metric, COUNT(*)::bigint AS row_count FROM organization_memberships t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.user_id::text = u.id::text
UNION ALL
SELECT 'notifications.user_id' AS metric, COUNT(*)::bigint AS row_count FROM notifications t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.user_id::text = u.id::text
UNION ALL
SELECT 'early_access_events.user_id' AS metric, COUNT(*)::bigint AS row_count FROM early_access_events t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.user_id::text = u.id::text
UNION ALL
SELECT 'early_access_signups.user_id' AS metric, COUNT(*)::bigint AS row_count FROM early_access_signups t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.user_id::text = u.id::text
UNION ALL
SELECT 'saved_list_views.user_id' AS metric, COUNT(*)::bigint AS row_count FROM saved_list_views t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.user_id::text = u.id::text
UNION ALL
SELECT 'audit_logs.user_id' AS metric, COUNT(*)::bigint AS row_count FROM audit_logs t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.user_id::text = u.id::text
UNION ALL
SELECT 'organization_data_snapshots.triggered_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM organization_data_snapshots t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.triggered_by_user_id::text = u.id::text;
