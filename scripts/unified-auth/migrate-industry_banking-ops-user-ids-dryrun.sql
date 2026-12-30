-- industry_banking dry-run counts (read-only). Connect: industry_banking
SELECT 'active_users_without_control_plane_user_id' AS metric, COUNT(*)::bigint AS row_count FROM "OpsUser" u WHERE u.status = 'ACTIVE' AND u.control_plane_user_id IS NULL
UNION ALL
SELECT 'pk_mismatch' AS metric, COUNT(*)::bigint AS row_count FROM "OpsUser" u WHERE u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text
UNION ALL
SELECT 'satellite_audit_logs.user_id' AS metric, COUNT(*)::bigint AS row_count FROM satellite_audit_logs t JOIN "OpsUser" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.user_id::text = u.id::text
UNION ALL
SELECT '"OpsRole"."limitsJson".actorUserId' AS metric, COUNT(*)::bigint AS row_count FROM "OpsRole" t JOIN "OpsUser" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."limitsJson"::jsonb->>'actorUserId' = u.id::text
UNION ALL
SELECT '"OpsRole"."limitsJson".userId' AS metric, COUNT(*)::bigint AS row_count FROM "OpsRole" t JOIN "OpsUser" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."limitsJson"::jsonb->>'userId' = u.id::text
UNION ALL
SELECT '"OpsRole"."limitsJson".createdByUserId' AS metric, COUNT(*)::bigint AS row_count FROM "OpsRole" t JOIN "OpsUser" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."limitsJson"::jsonb->>'createdByUserId' = u.id::text
UNION ALL
SELECT '"OpsRole"."limitsJson".authorUserId' AS metric, COUNT(*)::bigint AS row_count FROM "OpsRole" t JOIN "OpsUser" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."limitsJson"::jsonb->>'authorUserId' = u.id::text
UNION ALL
SELECT '"OpsRole"."limitsJson".ownerId' AS metric, COUNT(*)::bigint AS row_count FROM "OpsRole" t JOIN "OpsUser" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."limitsJson"::jsonb->>'ownerId' = u.id::text
UNION ALL
SELECT '"OpsRole"."limitsJson".assigneeId' AS metric, COUNT(*)::bigint AS row_count FROM "OpsRole" t JOIN "OpsUser" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."limitsJson"::jsonb->>'assigneeId' = u.id::text
UNION ALL
SELECT '"OpsRole"."limitsJson".inviterUserId' AS metric, COUNT(*)::bigint AS row_count FROM "OpsRole" t JOIN "OpsUser" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."limitsJson"::jsonb->>'inviterUserId' = u.id::text
UNION ALL
SELECT '"OpsRole"."limitsJson".inviteeUserId' AS metric, COUNT(*)::bigint AS row_count FROM "OpsRole" t JOIN "OpsUser" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."limitsJson"::jsonb->>'inviteeUserId' = u.id::text
UNION ALL
SELECT '"OpsActionLog"."metadataJson".actorUserId' AS metric, COUNT(*)::bigint AS row_count FROM "OpsActionLog" t JOIN "OpsUser" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."metadataJson"::jsonb->>'actorUserId' = u.id::text
UNION ALL
SELECT '"OpsActionLog"."metadataJson".userId' AS metric, COUNT(*)::bigint AS row_count FROM "OpsActionLog" t JOIN "OpsUser" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."metadataJson"::jsonb->>'userId' = u.id::text
UNION ALL
SELECT '"OpsActionLog"."metadataJson".createdByUserId' AS metric, COUNT(*)::bigint AS row_count FROM "OpsActionLog" t JOIN "OpsUser" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."metadataJson"::jsonb->>'createdByUserId' = u.id::text
UNION ALL
SELECT '"OpsActionLog"."metadataJson".authorUserId' AS metric, COUNT(*)::bigint AS row_count FROM "OpsActionLog" t JOIN "OpsUser" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."metadataJson"::jsonb->>'authorUserId' = u.id::text
UNION ALL
SELECT '"OpsActionLog"."metadataJson".ownerId' AS metric, COUNT(*)::bigint AS row_count FROM "OpsActionLog" t JOIN "OpsUser" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."metadataJson"::jsonb->>'ownerId' = u.id::text
UNION ALL
SELECT '"OpsActionLog"."metadataJson".assigneeId' AS metric, COUNT(*)::bigint AS row_count FROM "OpsActionLog" t JOIN "OpsUser" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."metadataJson"::jsonb->>'assigneeId' = u.id::text
UNION ALL
SELECT '"OpsActionLog"."metadataJson".inviterUserId' AS metric, COUNT(*)::bigint AS row_count FROM "OpsActionLog" t JOIN "OpsUser" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."metadataJson"::jsonb->>'inviterUserId' = u.id::text
UNION ALL
SELECT '"OpsActionLog"."metadataJson".inviteeUserId' AS metric, COUNT(*)::bigint AS row_count FROM "OpsActionLog" t JOIN "OpsUser" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."metadataJson"::jsonb->>'inviteeUserId' = u.id::text;
