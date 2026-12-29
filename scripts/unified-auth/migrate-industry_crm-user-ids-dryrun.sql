-- industry_crm dry-run counts (read-only). Connect: industry_crm
SELECT 'users_pk_mismatch' AS metric, COUNT(*)::bigint AS row_count FROM users u WHERE u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text
UNION ALL
SELECT '"ImportBatch".created_by' AS metric, COUNT(*)::bigint AS row_count FROM "ImportBatch" t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.created_by::text = u.id::text
UNION ALL
SELECT 'satellite_audit_logs.user_id' AS metric, COUNT(*)::bigint AS row_count FROM satellite_audit_logs t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.user_id::text = u.id::text
UNION ALL
SELECT '"IntegrationConnection".created_by' AS metric, COUNT(*)::bigint AS row_count FROM "IntegrationConnection" t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.created_by::text = u.id::text
UNION ALL
SELECT '"Conversation".assignee_id' AS metric, COUNT(*)::bigint AS row_count FROM "Conversation" t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.assignee_id::text = u.id::text
UNION ALL
SELECT '"Message".author_user_id' AS metric, COUNT(*)::bigint AS row_count FROM "Message" t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.author_user_id::text = u.id::text
UNION ALL
SELECT '"Call".user_id' AS metric, COUNT(*)::bigint AS row_count FROM "Call" t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.user_id::text = u.id::text
UNION ALL
SELECT '"UserTelephonyExtension".user_id' AS metric, COUNT(*)::bigint AS row_count FROM "UserTelephonyExtension" t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.user_id::text = u.id::text
UNION ALL
SELECT '"Task".assignee_id' AS metric, COUNT(*)::bigint AS row_count FROM "Task" t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.assignee_id::text = u.id::text
UNION ALL
SELECT '"Activity".author_id' AS metric, COUNT(*)::bigint AS row_count FROM "Activity" t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.author_id::text = u.id::text
UNION ALL
SELECT '"UserGroupMember".user_id' AS metric, COUNT(*)::bigint AS row_count FROM "UserGroupMember" t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.user_id::text = u.id::text
UNION ALL
SELECT '"SalesGoal".user_id' AS metric, COUNT(*)::bigint AS row_count FROM "SalesGoal" t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.user_id::text = u.id::text
UNION ALL
SELECT '"Lead".owner_id' AS metric, COUNT(*)::bigint AS row_count FROM "Lead" t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.owner_id::text = u.id::text;
