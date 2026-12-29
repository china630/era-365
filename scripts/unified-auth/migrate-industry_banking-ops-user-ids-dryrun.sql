-- industry_banking dry-run counts (read-only). Connect: industry_banking
SELECT 'users_pk_mismatch' AS metric, COUNT(*)::bigint AS row_count FROM ops_users u WHERE u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text
UNION ALL
SELECT 'satellite_audit_logs.user_id' AS metric, COUNT(*)::bigint AS row_count FROM satellite_audit_logs t JOIN ops_users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.user_id::text = u.id::text
UNION ALL
SELECT '"OpsSession".ops_user_id' AS metric, COUNT(*)::bigint AS row_count FROM "OpsSession" t JOIN ops_users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.ops_user_id::text = u.id::text
UNION ALL
SELECT '"OpsActionLog".ops_user_id' AS metric, COUNT(*)::bigint AS row_count FROM "OpsActionLog" t JOIN ops_users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.ops_user_id::text = u.id::text;
