-- industry_retail dry-run counts (read-only). Connect: industry_retail
SELECT 'users_pk_mismatch' AS metric, COUNT(*)::bigint AS row_count FROM users u WHERE u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text
UNION ALL
SELECT 'satellite_audit_logs.user_id' AS metric, COUNT(*)::bigint AS row_count FROM satellite_audit_logs t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.user_id::text = u.id::text
UNION ALL
SELECT 'user_logins.user_id' AS metric, COUNT(*)::bigint AS row_count FROM user_logins t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.user_id::text = u.id::text;
