-- industry_auto_service dry-run counts (read-only). Connect: industry_auto_service
SELECT 'active_users_without_control_plane_user_id' AS metric, COUNT(*)::bigint AS row_count FROM "User" u WHERE u.status = 'ACTIVE' AND u.control_plane_user_id IS NULL
UNION ALL
SELECT 'pk_mismatch' AS metric, COUNT(*)::bigint AS row_count FROM "User" u WHERE u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text
UNION ALL
SELECT 'satellite_audit_logs.user_id' AS metric, COUNT(*)::bigint AS row_count FROM satellite_audit_logs t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.user_id::text = u.id::text
UNION ALL
SELECT '"WorkOrder"."fiscalMetadata".actorUserId' AS metric, COUNT(*)::bigint AS row_count FROM "WorkOrder" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."fiscalMetadata"::jsonb->>'actorUserId' = u.id::text
UNION ALL
SELECT '"WorkOrder"."fiscalMetadata".userId' AS metric, COUNT(*)::bigint AS row_count FROM "WorkOrder" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."fiscalMetadata"::jsonb->>'userId' = u.id::text
UNION ALL
SELECT '"WorkOrder"."fiscalMetadata".createdByUserId' AS metric, COUNT(*)::bigint AS row_count FROM "WorkOrder" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."fiscalMetadata"::jsonb->>'createdByUserId' = u.id::text
UNION ALL
SELECT '"WorkOrder"."fiscalMetadata".authorUserId' AS metric, COUNT(*)::bigint AS row_count FROM "WorkOrder" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."fiscalMetadata"::jsonb->>'authorUserId' = u.id::text
UNION ALL
SELECT '"WorkOrder"."fiscalMetadata".ownerId' AS metric, COUNT(*)::bigint AS row_count FROM "WorkOrder" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."fiscalMetadata"::jsonb->>'ownerId' = u.id::text
UNION ALL
SELECT '"WorkOrder"."fiscalMetadata".assigneeId' AS metric, COUNT(*)::bigint AS row_count FROM "WorkOrder" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."fiscalMetadata"::jsonb->>'assigneeId' = u.id::text
UNION ALL
SELECT '"WorkOrder"."fiscalMetadata".inviterUserId' AS metric, COUNT(*)::bigint AS row_count FROM "WorkOrder" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."fiscalMetadata"::jsonb->>'inviterUserId' = u.id::text
UNION ALL
SELECT '"WorkOrder"."fiscalMetadata".inviteeUserId' AS metric, COUNT(*)::bigint AS row_count FROM "WorkOrder" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."fiscalMetadata"::jsonb->>'inviteeUserId' = u.id::text;
