-- industry_fnb_pos dry-run counts (read-only). Connect: industry_fnb_pos
SELECT 'active_users_without_control_plane_user_id' AS metric, COUNT(*)::bigint AS row_count FROM users u WHERE u.status = 'ACTIVE' AND u.control_plane_user_id IS NULL
UNION ALL
SELECT 'pk_mismatch' AS metric, COUNT(*)::bigint AS row_count FROM users u WHERE u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text
UNION ALL
SELECT 'menu_item_prices.created_by' AS metric, COUNT(*)::bigint AS row_count FROM menu_item_prices t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.created_by::text = u.id::text
UNION ALL
SELECT 'buffet_management_meals.actor_user_id' AS metric, COUNT(*)::bigint AS row_count FROM buffet_management_meals t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.actor_user_id::text = u.id::text
UNION ALL
SELECT 'buffet_management_meals.signed_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM buffet_management_meals t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.signed_by_user_id::text = u.id::text
UNION ALL
SELECT 'tickets.opened_by_name' AS metric, COUNT(*)::bigint AS row_count FROM tickets t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.opened_by_name::text = u.id::text
UNION ALL
SELECT 'tickets.closed_by_name' AS metric, COUNT(*)::bigint AS row_count FROM tickets t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.closed_by_name::text = u.id::text
UNION ALL
SELECT 'pos_shifts.opened_by' AS metric, COUNT(*)::bigint AS row_count FROM pos_shifts t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.opened_by::text = u.id::text
UNION ALL
SELECT 'satellite_audit_logs.user_id' AS metric, COUNT(*)::bigint AS row_count FROM satellite_audit_logs t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.user_id::text = u.id::text
UNION ALL
SELECT 'ticket_payments.created_by' AS metric, COUNT(*)::bigint AS row_count FROM ticket_payments t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.created_by::text = u.id::text
UNION ALL
SELECT 'shift_card_settlements.entered_by' AS metric, COUNT(*)::bigint AS row_count FROM shift_card_settlements t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.entered_by::text = u.id::text
UNION ALL
SELECT 'shift_day_closes.signed_by' AS metric, COUNT(*)::bigint AS row_count FROM shift_day_closes t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.signed_by::text = u.id::text
UNION ALL
SELECT 'fnb_settings.updated_by' AS metric, COUNT(*)::bigint AS row_count FROM fnb_settings t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.updated_by::text = u.id::text
UNION ALL
SELECT 'outlets.x_report_hidden.actorUserId' AS metric, COUNT(*)::bigint AS row_count FROM outlets t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.x_report_hidden::jsonb->>'actorUserId' = u.id::text
UNION ALL
SELECT 'outlets.x_report_hidden.userId' AS metric, COUNT(*)::bigint AS row_count FROM outlets t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.x_report_hidden::jsonb->>'userId' = u.id::text
UNION ALL
SELECT 'outlets.x_report_hidden.createdByUserId' AS metric, COUNT(*)::bigint AS row_count FROM outlets t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.x_report_hidden::jsonb->>'createdByUserId' = u.id::text
UNION ALL
SELECT 'outlets.x_report_hidden.authorUserId' AS metric, COUNT(*)::bigint AS row_count FROM outlets t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.x_report_hidden::jsonb->>'authorUserId' = u.id::text
UNION ALL
SELECT 'outlets.x_report_hidden.ownerId' AS metric, COUNT(*)::bigint AS row_count FROM outlets t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.x_report_hidden::jsonb->>'ownerId' = u.id::text
UNION ALL
SELECT 'outlets.x_report_hidden.assigneeId' AS metric, COUNT(*)::bigint AS row_count FROM outlets t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.x_report_hidden::jsonb->>'assigneeId' = u.id::text
UNION ALL
SELECT 'outlets.x_report_hidden.inviterUserId' AS metric, COUNT(*)::bigint AS row_count FROM outlets t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.x_report_hidden::jsonb->>'inviterUserId' = u.id::text
UNION ALL
SELECT 'outlets.x_report_hidden.inviteeUserId' AS metric, COUNT(*)::bigint AS row_count FROM outlets t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.x_report_hidden::jsonb->>'inviteeUserId' = u.id::text
UNION ALL
SELECT 'tickets.fiscal_metadata.actorUserId' AS metric, COUNT(*)::bigint AS row_count FROM tickets t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.fiscal_metadata::jsonb->>'actorUserId' = u.id::text
UNION ALL
SELECT 'tickets.fiscal_metadata.userId' AS metric, COUNT(*)::bigint AS row_count FROM tickets t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.fiscal_metadata::jsonb->>'userId' = u.id::text
UNION ALL
SELECT 'tickets.fiscal_metadata.createdByUserId' AS metric, COUNT(*)::bigint AS row_count FROM tickets t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.fiscal_metadata::jsonb->>'createdByUserId' = u.id::text
UNION ALL
SELECT 'tickets.fiscal_metadata.authorUserId' AS metric, COUNT(*)::bigint AS row_count FROM tickets t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.fiscal_metadata::jsonb->>'authorUserId' = u.id::text
UNION ALL
SELECT 'tickets.fiscal_metadata.ownerId' AS metric, COUNT(*)::bigint AS row_count FROM tickets t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.fiscal_metadata::jsonb->>'ownerId' = u.id::text
UNION ALL
SELECT 'tickets.fiscal_metadata.assigneeId' AS metric, COUNT(*)::bigint AS row_count FROM tickets t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.fiscal_metadata::jsonb->>'assigneeId' = u.id::text
UNION ALL
SELECT 'tickets.fiscal_metadata.inviterUserId' AS metric, COUNT(*)::bigint AS row_count FROM tickets t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.fiscal_metadata::jsonb->>'inviterUserId' = u.id::text
UNION ALL
SELECT 'tickets.fiscal_metadata.inviteeUserId' AS metric, COUNT(*)::bigint AS row_count FROM tickets t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.fiscal_metadata::jsonb->>'inviteeUserId' = u.id::text
UNION ALL
SELECT 'fnb_org_profiles.buffet_cost_settings_json.actorUserId' AS metric, COUNT(*)::bigint AS row_count FROM fnb_org_profiles t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.buffet_cost_settings_json::jsonb->>'actorUserId' = u.id::text
UNION ALL
SELECT 'fnb_org_profiles.buffet_cost_settings_json.userId' AS metric, COUNT(*)::bigint AS row_count FROM fnb_org_profiles t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.buffet_cost_settings_json::jsonb->>'userId' = u.id::text
UNION ALL
SELECT 'fnb_org_profiles.buffet_cost_settings_json.createdByUserId' AS metric, COUNT(*)::bigint AS row_count FROM fnb_org_profiles t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.buffet_cost_settings_json::jsonb->>'createdByUserId' = u.id::text
UNION ALL
SELECT 'fnb_org_profiles.buffet_cost_settings_json.authorUserId' AS metric, COUNT(*)::bigint AS row_count FROM fnb_org_profiles t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.buffet_cost_settings_json::jsonb->>'authorUserId' = u.id::text
UNION ALL
SELECT 'fnb_org_profiles.buffet_cost_settings_json.ownerId' AS metric, COUNT(*)::bigint AS row_count FROM fnb_org_profiles t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.buffet_cost_settings_json::jsonb->>'ownerId' = u.id::text
UNION ALL
SELECT 'fnb_org_profiles.buffet_cost_settings_json.assigneeId' AS metric, COUNT(*)::bigint AS row_count FROM fnb_org_profiles t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.buffet_cost_settings_json::jsonb->>'assigneeId' = u.id::text
UNION ALL
SELECT 'fnb_org_profiles.buffet_cost_settings_json.inviterUserId' AS metric, COUNT(*)::bigint AS row_count FROM fnb_org_profiles t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.buffet_cost_settings_json::jsonb->>'inviterUserId' = u.id::text
UNION ALL
SELECT 'fnb_org_profiles.buffet_cost_settings_json.inviteeUserId' AS metric, COUNT(*)::bigint AS row_count FROM fnb_org_profiles t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.buffet_cost_settings_json::jsonb->>'inviteeUserId' = u.id::text
UNION ALL
SELECT 'fnb_org_profiles.integration_settings_json.actorUserId' AS metric, COUNT(*)::bigint AS row_count FROM fnb_org_profiles t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.integration_settings_json::jsonb->>'actorUserId' = u.id::text
UNION ALL
SELECT 'fnb_org_profiles.integration_settings_json.userId' AS metric, COUNT(*)::bigint AS row_count FROM fnb_org_profiles t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.integration_settings_json::jsonb->>'userId' = u.id::text
UNION ALL
SELECT 'fnb_org_profiles.integration_settings_json.createdByUserId' AS metric, COUNT(*)::bigint AS row_count FROM fnb_org_profiles t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.integration_settings_json::jsonb->>'createdByUserId' = u.id::text
UNION ALL
SELECT 'fnb_org_profiles.integration_settings_json.authorUserId' AS metric, COUNT(*)::bigint AS row_count FROM fnb_org_profiles t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.integration_settings_json::jsonb->>'authorUserId' = u.id::text
UNION ALL
SELECT 'fnb_org_profiles.integration_settings_json.ownerId' AS metric, COUNT(*)::bigint AS row_count FROM fnb_org_profiles t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.integration_settings_json::jsonb->>'ownerId' = u.id::text
UNION ALL
SELECT 'fnb_org_profiles.integration_settings_json.assigneeId' AS metric, COUNT(*)::bigint AS row_count FROM fnb_org_profiles t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.integration_settings_json::jsonb->>'assigneeId' = u.id::text
UNION ALL
SELECT 'fnb_org_profiles.integration_settings_json.inviterUserId' AS metric, COUNT(*)::bigint AS row_count FROM fnb_org_profiles t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.integration_settings_json::jsonb->>'inviterUserId' = u.id::text
UNION ALL
SELECT 'fnb_org_profiles.integration_settings_json.inviteeUserId' AS metric, COUNT(*)::bigint AS row_count FROM fnb_org_profiles t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.integration_settings_json::jsonb->>'inviteeUserId' = u.id::text
UNION ALL
SELECT 'print_jobs.payload.actorUserId' AS metric, COUNT(*)::bigint AS row_count FROM print_jobs t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.payload::jsonb->>'actorUserId' = u.id::text
UNION ALL
SELECT 'print_jobs.payload.userId' AS metric, COUNT(*)::bigint AS row_count FROM print_jobs t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.payload::jsonb->>'userId' = u.id::text
UNION ALL
SELECT 'print_jobs.payload.createdByUserId' AS metric, COUNT(*)::bigint AS row_count FROM print_jobs t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.payload::jsonb->>'createdByUserId' = u.id::text
UNION ALL
SELECT 'print_jobs.payload.authorUserId' AS metric, COUNT(*)::bigint AS row_count FROM print_jobs t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.payload::jsonb->>'authorUserId' = u.id::text
UNION ALL
SELECT 'print_jobs.payload.ownerId' AS metric, COUNT(*)::bigint AS row_count FROM print_jobs t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.payload::jsonb->>'ownerId' = u.id::text
UNION ALL
SELECT 'print_jobs.payload.assigneeId' AS metric, COUNT(*)::bigint AS row_count FROM print_jobs t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.payload::jsonb->>'assigneeId' = u.id::text
UNION ALL
SELECT 'print_jobs.payload.inviterUserId' AS metric, COUNT(*)::bigint AS row_count FROM print_jobs t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.payload::jsonb->>'inviterUserId' = u.id::text
UNION ALL
SELECT 'print_jobs.payload.inviteeUserId' AS metric, COUNT(*)::bigint AS row_count FROM print_jobs t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.payload::jsonb->>'inviteeUserId' = u.id::text
UNION ALL
SELECT 'fnb_settings.value_json.actorUserId' AS metric, COUNT(*)::bigint AS row_count FROM fnb_settings t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.value_json::jsonb->>'actorUserId' = u.id::text
UNION ALL
SELECT 'fnb_settings.value_json.userId' AS metric, COUNT(*)::bigint AS row_count FROM fnb_settings t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.value_json::jsonb->>'userId' = u.id::text
UNION ALL
SELECT 'fnb_settings.value_json.createdByUserId' AS metric, COUNT(*)::bigint AS row_count FROM fnb_settings t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.value_json::jsonb->>'createdByUserId' = u.id::text
UNION ALL
SELECT 'fnb_settings.value_json.authorUserId' AS metric, COUNT(*)::bigint AS row_count FROM fnb_settings t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.value_json::jsonb->>'authorUserId' = u.id::text
UNION ALL
SELECT 'fnb_settings.value_json.ownerId' AS metric, COUNT(*)::bigint AS row_count FROM fnb_settings t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.value_json::jsonb->>'ownerId' = u.id::text
UNION ALL
SELECT 'fnb_settings.value_json.assigneeId' AS metric, COUNT(*)::bigint AS row_count FROM fnb_settings t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.value_json::jsonb->>'assigneeId' = u.id::text
UNION ALL
SELECT 'fnb_settings.value_json.inviterUserId' AS metric, COUNT(*)::bigint AS row_count FROM fnb_settings t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.value_json::jsonb->>'inviterUserId' = u.id::text
UNION ALL
SELECT 'fnb_settings.value_json.inviteeUserId' AS metric, COUNT(*)::bigint AS row_count FROM fnb_settings t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.value_json::jsonb->>'inviteeUserId' = u.id::text
UNION ALL
SELECT 'fnb_client_ops.response_json.actorUserId' AS metric, COUNT(*)::bigint AS row_count FROM fnb_client_ops t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.response_json::jsonb->>'actorUserId' = u.id::text
UNION ALL
SELECT 'fnb_client_ops.response_json.userId' AS metric, COUNT(*)::bigint AS row_count FROM fnb_client_ops t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.response_json::jsonb->>'userId' = u.id::text
UNION ALL
SELECT 'fnb_client_ops.response_json.createdByUserId' AS metric, COUNT(*)::bigint AS row_count FROM fnb_client_ops t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.response_json::jsonb->>'createdByUserId' = u.id::text
UNION ALL
SELECT 'fnb_client_ops.response_json.authorUserId' AS metric, COUNT(*)::bigint AS row_count FROM fnb_client_ops t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.response_json::jsonb->>'authorUserId' = u.id::text
UNION ALL
SELECT 'fnb_client_ops.response_json.ownerId' AS metric, COUNT(*)::bigint AS row_count FROM fnb_client_ops t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.response_json::jsonb->>'ownerId' = u.id::text
UNION ALL
SELECT 'fnb_client_ops.response_json.assigneeId' AS metric, COUNT(*)::bigint AS row_count FROM fnb_client_ops t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.response_json::jsonb->>'assigneeId' = u.id::text
UNION ALL
SELECT 'fnb_client_ops.response_json.inviterUserId' AS metric, COUNT(*)::bigint AS row_count FROM fnb_client_ops t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.response_json::jsonb->>'inviterUserId' = u.id::text
UNION ALL
SELECT 'fnb_client_ops.response_json.inviteeUserId' AS metric, COUNT(*)::bigint AS row_count FROM fnb_client_ops t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.response_json::jsonb->>'inviteeUserId' = u.id::text;
