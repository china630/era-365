-- industry_fnb_pos dry-run counts (read-only). Connect: industry_fnb_pos
SELECT 'users_pk_mismatch' AS metric, COUNT(*)::bigint AS row_count FROM users u WHERE u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text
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
SELECT 'fnb_settings.updated_by' AS metric, COUNT(*)::bigint AS row_count FROM fnb_settings t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.updated_by::text = u.id::text;
