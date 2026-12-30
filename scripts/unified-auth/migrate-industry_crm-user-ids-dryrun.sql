-- industry_crm dry-run counts (read-only). Connect: industry_crm
SELECT 'active_users_without_control_plane_user_id' AS metric, COUNT(*)::bigint AS row_count FROM "User" u WHERE u.status = 'ACTIVE' AND u.control_plane_user_id IS NULL
UNION ALL
SELECT 'pk_mismatch' AS metric, COUNT(*)::bigint AS row_count FROM "User" u WHERE u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text
UNION ALL
SELECT '"ImportBatch"."createdBy"' AS metric, COUNT(*)::bigint AS row_count FROM "ImportBatch" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."createdBy"::text = u.id::text
UNION ALL
SELECT 'satellite_audit_logs.user_id' AS metric, COUNT(*)::bigint AS row_count FROM satellite_audit_logs t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.user_id::text = u.id::text
UNION ALL
SELECT '"IntegrationConnection".created_by' AS metric, COUNT(*)::bigint AS row_count FROM "IntegrationConnection" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.created_by::text = u.id::text
UNION ALL
SELECT '"Conversation".assignee_id' AS metric, COUNT(*)::bigint AS row_count FROM "Conversation" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.assignee_id::text = u.id::text
UNION ALL
SELECT '"Message".author_user_id' AS metric, COUNT(*)::bigint AS row_count FROM "Message" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.author_user_id::text = u.id::text
UNION ALL
SELECT '"Call".user_id' AS metric, COUNT(*)::bigint AS row_count FROM "Call" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.user_id::text = u.id::text
UNION ALL
SELECT '"UserTelephonyExtension".user_id' AS metric, COUNT(*)::bigint AS row_count FROM "UserTelephonyExtension" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.user_id::text = u.id::text
UNION ALL
SELECT '"Task".assignee_id' AS metric, COUNT(*)::bigint AS row_count FROM "Task" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.assignee_id::text = u.id::text
UNION ALL
SELECT '"Activity".author_id' AS metric, COUNT(*)::bigint AS row_count FROM "Activity" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.author_id::text = u.id::text
UNION ALL
SELECT '"UserGroupMember".user_id' AS metric, COUNT(*)::bigint AS row_count FROM "UserGroupMember" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.user_id::text = u.id::text
UNION ALL
SELECT '"SalesGoal".user_id' AS metric, COUNT(*)::bigint AS row_count FROM "SalesGoal" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.user_id::text = u.id::text;
