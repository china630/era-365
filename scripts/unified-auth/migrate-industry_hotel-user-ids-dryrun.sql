-- industry_hotel dry-run counts (read-only). Connect: industry_hotel
SELECT 'active_users_without_control_plane_user_id' AS metric, COUNT(*)::bigint AS row_count FROM "User" u WHERE u.status = 'ACTIVE' AND u.control_plane_user_id IS NULL
UNION ALL
SELECT 'pk_mismatch' AS metric, COUNT(*)::bigint AS row_count FROM "User" u WHERE u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text
UNION ALL
SELECT '"ReservationCommercialPeriod"."createdByUserId"' AS metric, COUNT(*)::bigint AS row_count FROM "ReservationCommercialPeriod" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."createdByUserId"::text = u.id::text
UNION ALL
SELECT '"RoomChangePlan"."createdByUserId"' AS metric, COUNT(*)::bigint AS row_count FROM "RoomChangePlan" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."createdByUserId"::text = u.id::text
UNION ALL
SELECT '"LaundryTicket"."postedByUserId"' AS metric, COUNT(*)::bigint AS row_count FROM "LaundryTicket" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."postedByUserId"::text = u.id::text
UNION ALL
SELECT '"FolioPayment".created_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM "FolioPayment" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.created_by_user_id::text = u.id::text
UNION ALL
SELECT '"GuestDebtEntry".created_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM "GuestDebtEntry" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.created_by_user_id::text = u.id::text
UNION ALL
SELECT '"GuestDebtPayment".created_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM "GuestDebtPayment" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.created_by_user_id::text = u.id::text
UNION ALL
SELECT '"HotelPaymentProviderConfig"."updatedBy"' AS metric, COUNT(*)::bigint AS row_count FROM "HotelPaymentProviderConfig" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."updatedBy"::text = u.id::text
UNION ALL
SELECT '"HotelPaymentIntent"."createdByUserId"' AS metric, COUNT(*)::bigint AS row_count FROM "HotelPaymentIntent" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."createdByUserId"::text = u.id::text
UNION ALL
SELECT '"HotelYearBoundary"."actorUserId"' AS metric, COUNT(*)::bigint AS row_count FROM "HotelYearBoundary" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."actorUserId"::text = u.id::text
UNION ALL
SELECT '"MaintenanceWorkOrder"."assigneeId"' AS metric, COUNT(*)::bigint AS row_count FROM "MaintenanceWorkOrder" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."assigneeId"::text = u.id::text
UNION ALL
SELECT '"HotelServiceTask"."assigneeId"' AS metric, COUNT(*)::bigint AS row_count FROM "HotelServiceTask" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."assigneeId"::text = u.id::text
UNION ALL
SELECT '"HotelServiceTask"."createdBy"' AS metric, COUNT(*)::bigint AS row_count FROM "HotelServiceTask" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."createdBy"::text = u.id::text
UNION ALL
SELECT '"QuotaChange"."userId"' AS metric, COUNT(*)::bigint AS row_count FROM "QuotaChange" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."userId"::text = u.id::text
UNION ALL
SELECT 'satellite_audit_logs.user_id' AS metric, COUNT(*)::bigint AS row_count FROM satellite_audit_logs t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.user_id::text = u.id::text
UNION ALL
SELECT '"RatePlanSellVersion"."createdById"' AS metric, COUNT(*)::bigint AS row_count FROM "RatePlanSellVersion" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."createdById"::text = u.id::text
UNION ALL
SELECT '"PricingComponentVersion"."createdById"' AS metric, COUNT(*)::bigint AS row_count FROM "PricingComponentVersion" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."createdById"::text = u.id::text
UNION ALL
SELECT '"HotelApiKey"."createdBy"' AS metric, COUNT(*)::bigint AS row_count FROM "HotelApiKey" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."createdBy"::text = u.id::text
UNION ALL
SELECT '"ChannelManagerBinding"."ibeAllowedOrigins".actorUserId' AS metric, COUNT(*)::bigint AS row_count FROM "ChannelManagerBinding" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."ibeAllowedOrigins"::jsonb->>'actorUserId' = u.id::text
UNION ALL
SELECT '"ChannelManagerBinding"."ibeAllowedOrigins".userId' AS metric, COUNT(*)::bigint AS row_count FROM "ChannelManagerBinding" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."ibeAllowedOrigins"::jsonb->>'userId' = u.id::text
UNION ALL
SELECT '"ChannelManagerBinding"."ibeAllowedOrigins".createdByUserId' AS metric, COUNT(*)::bigint AS row_count FROM "ChannelManagerBinding" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."ibeAllowedOrigins"::jsonb->>'createdByUserId' = u.id::text
UNION ALL
SELECT '"ChannelManagerBinding"."ibeAllowedOrigins".authorUserId' AS metric, COUNT(*)::bigint AS row_count FROM "ChannelManagerBinding" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."ibeAllowedOrigins"::jsonb->>'authorUserId' = u.id::text
UNION ALL
SELECT '"ChannelManagerBinding"."ibeAllowedOrigins".ownerId' AS metric, COUNT(*)::bigint AS row_count FROM "ChannelManagerBinding" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."ibeAllowedOrigins"::jsonb->>'ownerId' = u.id::text
UNION ALL
SELECT '"ChannelManagerBinding"."ibeAllowedOrigins".assigneeId' AS metric, COUNT(*)::bigint AS row_count FROM "ChannelManagerBinding" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."ibeAllowedOrigins"::jsonb->>'assigneeId' = u.id::text
UNION ALL
SELECT '"ChannelManagerBinding"."ibeAllowedOrigins".inviterUserId' AS metric, COUNT(*)::bigint AS row_count FROM "ChannelManagerBinding" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."ibeAllowedOrigins"::jsonb->>'inviterUserId' = u.id::text
UNION ALL
SELECT '"ChannelManagerBinding"."ibeAllowedOrigins".inviteeUserId' AS metric, COUNT(*)::bigint AS row_count FROM "ChannelManagerBinding" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."ibeAllowedOrigins"::jsonb->>'inviteeUserId' = u.id::text
UNION ALL
SELECT '"FolioPayment"."fiscalMetadata".actorUserId' AS metric, COUNT(*)::bigint AS row_count FROM "FolioPayment" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."fiscalMetadata"::jsonb->>'actorUserId' = u.id::text
UNION ALL
SELECT '"FolioPayment"."fiscalMetadata".userId' AS metric, COUNT(*)::bigint AS row_count FROM "FolioPayment" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."fiscalMetadata"::jsonb->>'userId' = u.id::text
UNION ALL
SELECT '"FolioPayment"."fiscalMetadata".createdByUserId' AS metric, COUNT(*)::bigint AS row_count FROM "FolioPayment" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."fiscalMetadata"::jsonb->>'createdByUserId' = u.id::text
UNION ALL
SELECT '"FolioPayment"."fiscalMetadata".authorUserId' AS metric, COUNT(*)::bigint AS row_count FROM "FolioPayment" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."fiscalMetadata"::jsonb->>'authorUserId' = u.id::text
UNION ALL
SELECT '"FolioPayment"."fiscalMetadata".ownerId' AS metric, COUNT(*)::bigint AS row_count FROM "FolioPayment" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."fiscalMetadata"::jsonb->>'ownerId' = u.id::text
UNION ALL
SELECT '"FolioPayment"."fiscalMetadata".assigneeId' AS metric, COUNT(*)::bigint AS row_count FROM "FolioPayment" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."fiscalMetadata"::jsonb->>'assigneeId' = u.id::text
UNION ALL
SELECT '"FolioPayment"."fiscalMetadata".inviterUserId' AS metric, COUNT(*)::bigint AS row_count FROM "FolioPayment" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."fiscalMetadata"::jsonb->>'inviterUserId' = u.id::text
UNION ALL
SELECT '"FolioPayment"."fiscalMetadata".inviteeUserId' AS metric, COUNT(*)::bigint AS row_count FROM "FolioPayment" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."fiscalMetadata"::jsonb->>'inviteeUserId' = u.id::text
UNION ALL
SELECT '"FolioDeposit"."fiscalMetadata".actorUserId' AS metric, COUNT(*)::bigint AS row_count FROM "FolioDeposit" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."fiscalMetadata"::jsonb->>'actorUserId' = u.id::text
UNION ALL
SELECT '"FolioDeposit"."fiscalMetadata".userId' AS metric, COUNT(*)::bigint AS row_count FROM "FolioDeposit" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."fiscalMetadata"::jsonb->>'userId' = u.id::text
UNION ALL
SELECT '"FolioDeposit"."fiscalMetadata".createdByUserId' AS metric, COUNT(*)::bigint AS row_count FROM "FolioDeposit" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."fiscalMetadata"::jsonb->>'createdByUserId' = u.id::text
UNION ALL
SELECT '"FolioDeposit"."fiscalMetadata".authorUserId' AS metric, COUNT(*)::bigint AS row_count FROM "FolioDeposit" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."fiscalMetadata"::jsonb->>'authorUserId' = u.id::text
UNION ALL
SELECT '"FolioDeposit"."fiscalMetadata".ownerId' AS metric, COUNT(*)::bigint AS row_count FROM "FolioDeposit" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."fiscalMetadata"::jsonb->>'ownerId' = u.id::text
UNION ALL
SELECT '"FolioDeposit"."fiscalMetadata".assigneeId' AS metric, COUNT(*)::bigint AS row_count FROM "FolioDeposit" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."fiscalMetadata"::jsonb->>'assigneeId' = u.id::text
UNION ALL
SELECT '"FolioDeposit"."fiscalMetadata".inviterUserId' AS metric, COUNT(*)::bigint AS row_count FROM "FolioDeposit" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."fiscalMetadata"::jsonb->>'inviterUserId' = u.id::text
UNION ALL
SELECT '"FolioDeposit"."fiscalMetadata".inviteeUserId' AS metric, COUNT(*)::bigint AS row_count FROM "FolioDeposit" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."fiscalMetadata"::jsonb->>'inviteeUserId' = u.id::text
UNION ALL
SELECT '"HotelPaymentIntent"."fiscalMetadata".actorUserId' AS metric, COUNT(*)::bigint AS row_count FROM "HotelPaymentIntent" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."fiscalMetadata"::jsonb->>'actorUserId' = u.id::text
UNION ALL
SELECT '"HotelPaymentIntent"."fiscalMetadata".userId' AS metric, COUNT(*)::bigint AS row_count FROM "HotelPaymentIntent" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."fiscalMetadata"::jsonb->>'userId' = u.id::text
UNION ALL
SELECT '"HotelPaymentIntent"."fiscalMetadata".createdByUserId' AS metric, COUNT(*)::bigint AS row_count FROM "HotelPaymentIntent" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."fiscalMetadata"::jsonb->>'createdByUserId' = u.id::text
UNION ALL
SELECT '"HotelPaymentIntent"."fiscalMetadata".authorUserId' AS metric, COUNT(*)::bigint AS row_count FROM "HotelPaymentIntent" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."fiscalMetadata"::jsonb->>'authorUserId' = u.id::text
UNION ALL
SELECT '"HotelPaymentIntent"."fiscalMetadata".ownerId' AS metric, COUNT(*)::bigint AS row_count FROM "HotelPaymentIntent" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."fiscalMetadata"::jsonb->>'ownerId' = u.id::text
UNION ALL
SELECT '"HotelPaymentIntent"."fiscalMetadata".assigneeId' AS metric, COUNT(*)::bigint AS row_count FROM "HotelPaymentIntent" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."fiscalMetadata"::jsonb->>'assigneeId' = u.id::text
UNION ALL
SELECT '"HotelPaymentIntent"."fiscalMetadata".inviterUserId' AS metric, COUNT(*)::bigint AS row_count FROM "HotelPaymentIntent" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."fiscalMetadata"::jsonb->>'inviterUserId' = u.id::text
UNION ALL
SELECT '"HotelPaymentIntent"."fiscalMetadata".inviteeUserId' AS metric, COUNT(*)::bigint AS row_count FROM "HotelPaymentIntent" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."fiscalMetadata"::jsonb->>'inviteeUserId' = u.id::text
UNION ALL
SELECT '"SettlementPendingCharge"."fiscalMetadata".actorUserId' AS metric, COUNT(*)::bigint AS row_count FROM "SettlementPendingCharge" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."fiscalMetadata"::jsonb->>'actorUserId' = u.id::text
UNION ALL
SELECT '"SettlementPendingCharge"."fiscalMetadata".userId' AS metric, COUNT(*)::bigint AS row_count FROM "SettlementPendingCharge" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."fiscalMetadata"::jsonb->>'userId' = u.id::text
UNION ALL
SELECT '"SettlementPendingCharge"."fiscalMetadata".createdByUserId' AS metric, COUNT(*)::bigint AS row_count FROM "SettlementPendingCharge" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."fiscalMetadata"::jsonb->>'createdByUserId' = u.id::text
UNION ALL
SELECT '"SettlementPendingCharge"."fiscalMetadata".authorUserId' AS metric, COUNT(*)::bigint AS row_count FROM "SettlementPendingCharge" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."fiscalMetadata"::jsonb->>'authorUserId' = u.id::text
UNION ALL
SELECT '"SettlementPendingCharge"."fiscalMetadata".ownerId' AS metric, COUNT(*)::bigint AS row_count FROM "SettlementPendingCharge" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."fiscalMetadata"::jsonb->>'ownerId' = u.id::text
UNION ALL
SELECT '"SettlementPendingCharge"."fiscalMetadata".assigneeId' AS metric, COUNT(*)::bigint AS row_count FROM "SettlementPendingCharge" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."fiscalMetadata"::jsonb->>'assigneeId' = u.id::text
UNION ALL
SELECT '"SettlementPendingCharge"."fiscalMetadata".inviterUserId' AS metric, COUNT(*)::bigint AS row_count FROM "SettlementPendingCharge" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."fiscalMetadata"::jsonb->>'inviterUserId' = u.id::text
UNION ALL
SELECT '"SettlementPendingCharge"."fiscalMetadata".inviteeUserId' AS metric, COUNT(*)::bigint AS row_count FROM "SettlementPendingCharge" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."fiscalMetadata"::jsonb->>'inviteeUserId' = u.id::text
UNION ALL
SELECT '"HotelTaskChecklistTemplate".items.actorUserId' AS metric, COUNT(*)::bigint AS row_count FROM "HotelTaskChecklistTemplate" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.items::jsonb->>'actorUserId' = u.id::text
UNION ALL
SELECT '"HotelTaskChecklistTemplate".items.userId' AS metric, COUNT(*)::bigint AS row_count FROM "HotelTaskChecklistTemplate" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.items::jsonb->>'userId' = u.id::text
UNION ALL
SELECT '"HotelTaskChecklistTemplate".items.createdByUserId' AS metric, COUNT(*)::bigint AS row_count FROM "HotelTaskChecklistTemplate" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.items::jsonb->>'createdByUserId' = u.id::text
UNION ALL
SELECT '"HotelTaskChecklistTemplate".items.authorUserId' AS metric, COUNT(*)::bigint AS row_count FROM "HotelTaskChecklistTemplate" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.items::jsonb->>'authorUserId' = u.id::text
UNION ALL
SELECT '"HotelTaskChecklistTemplate".items.ownerId' AS metric, COUNT(*)::bigint AS row_count FROM "HotelTaskChecklistTemplate" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.items::jsonb->>'ownerId' = u.id::text
UNION ALL
SELECT '"HotelTaskChecklistTemplate".items.assigneeId' AS metric, COUNT(*)::bigint AS row_count FROM "HotelTaskChecklistTemplate" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.items::jsonb->>'assigneeId' = u.id::text
UNION ALL
SELECT '"HotelTaskChecklistTemplate".items.inviterUserId' AS metric, COUNT(*)::bigint AS row_count FROM "HotelTaskChecklistTemplate" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.items::jsonb->>'inviterUserId' = u.id::text
UNION ALL
SELECT '"HotelTaskChecklistTemplate".items.inviteeUserId' AS metric, COUNT(*)::bigint AS row_count FROM "HotelTaskChecklistTemplate" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.items::jsonb->>'inviteeUserId' = u.id::text
UNION ALL
SELECT '"HotelServiceTask"."checklistState".actorUserId' AS metric, COUNT(*)::bigint AS row_count FROM "HotelServiceTask" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."checklistState"::jsonb->>'actorUserId' = u.id::text
UNION ALL
SELECT '"HotelServiceTask"."checklistState".userId' AS metric, COUNT(*)::bigint AS row_count FROM "HotelServiceTask" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."checklistState"::jsonb->>'userId' = u.id::text
UNION ALL
SELECT '"HotelServiceTask"."checklistState".createdByUserId' AS metric, COUNT(*)::bigint AS row_count FROM "HotelServiceTask" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."checklistState"::jsonb->>'createdByUserId' = u.id::text
UNION ALL
SELECT '"HotelServiceTask"."checklistState".authorUserId' AS metric, COUNT(*)::bigint AS row_count FROM "HotelServiceTask" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."checklistState"::jsonb->>'authorUserId' = u.id::text
UNION ALL
SELECT '"HotelServiceTask"."checklistState".ownerId' AS metric, COUNT(*)::bigint AS row_count FROM "HotelServiceTask" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."checklistState"::jsonb->>'ownerId' = u.id::text
UNION ALL
SELECT '"HotelServiceTask"."checklistState".assigneeId' AS metric, COUNT(*)::bigint AS row_count FROM "HotelServiceTask" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."checklistState"::jsonb->>'assigneeId' = u.id::text
UNION ALL
SELECT '"HotelServiceTask"."checklistState".inviterUserId' AS metric, COUNT(*)::bigint AS row_count FROM "HotelServiceTask" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."checklistState"::jsonb->>'inviterUserId' = u.id::text
UNION ALL
SELECT '"HotelServiceTask"."checklistState".inviteeUserId' AS metric, COUNT(*)::bigint AS row_count FROM "HotelServiceTask" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."checklistState"::jsonb->>'inviteeUserId' = u.id::text
UNION ALL
SELECT '"HotelServiceTask"."photoKeys".actorUserId' AS metric, COUNT(*)::bigint AS row_count FROM "HotelServiceTask" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."photoKeys"::jsonb->>'actorUserId' = u.id::text
UNION ALL
SELECT '"HotelServiceTask"."photoKeys".userId' AS metric, COUNT(*)::bigint AS row_count FROM "HotelServiceTask" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."photoKeys"::jsonb->>'userId' = u.id::text
UNION ALL
SELECT '"HotelServiceTask"."photoKeys".createdByUserId' AS metric, COUNT(*)::bigint AS row_count FROM "HotelServiceTask" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."photoKeys"::jsonb->>'createdByUserId' = u.id::text
UNION ALL
SELECT '"HotelServiceTask"."photoKeys".authorUserId' AS metric, COUNT(*)::bigint AS row_count FROM "HotelServiceTask" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."photoKeys"::jsonb->>'authorUserId' = u.id::text
UNION ALL
SELECT '"HotelServiceTask"."photoKeys".ownerId' AS metric, COUNT(*)::bigint AS row_count FROM "HotelServiceTask" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."photoKeys"::jsonb->>'ownerId' = u.id::text
UNION ALL
SELECT '"HotelServiceTask"."photoKeys".assigneeId' AS metric, COUNT(*)::bigint AS row_count FROM "HotelServiceTask" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."photoKeys"::jsonb->>'assigneeId' = u.id::text
UNION ALL
SELECT '"HotelServiceTask"."photoKeys".inviterUserId' AS metric, COUNT(*)::bigint AS row_count FROM "HotelServiceTask" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."photoKeys"::jsonb->>'inviterUserId' = u.id::text
UNION ALL
SELECT '"HotelServiceTask"."photoKeys".inviteeUserId' AS metric, COUNT(*)::bigint AS row_count FROM "HotelServiceTask" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."photoKeys"::jsonb->>'inviteeUserId' = u.id::text
UNION ALL
SELECT '"ElektrawebFolioOutbox"."insertPayload".actorUserId' AS metric, COUNT(*)::bigint AS row_count FROM "ElektrawebFolioOutbox" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."insertPayload"::jsonb->>'actorUserId' = u.id::text
UNION ALL
SELECT '"ElektrawebFolioOutbox"."insertPayload".userId' AS metric, COUNT(*)::bigint AS row_count FROM "ElektrawebFolioOutbox" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."insertPayload"::jsonb->>'userId' = u.id::text
UNION ALL
SELECT '"ElektrawebFolioOutbox"."insertPayload".createdByUserId' AS metric, COUNT(*)::bigint AS row_count FROM "ElektrawebFolioOutbox" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."insertPayload"::jsonb->>'createdByUserId' = u.id::text
UNION ALL
SELECT '"ElektrawebFolioOutbox"."insertPayload".authorUserId' AS metric, COUNT(*)::bigint AS row_count FROM "ElektrawebFolioOutbox" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."insertPayload"::jsonb->>'authorUserId' = u.id::text
UNION ALL
SELECT '"ElektrawebFolioOutbox"."insertPayload".ownerId' AS metric, COUNT(*)::bigint AS row_count FROM "ElektrawebFolioOutbox" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."insertPayload"::jsonb->>'ownerId' = u.id::text
UNION ALL
SELECT '"ElektrawebFolioOutbox"."insertPayload".assigneeId' AS metric, COUNT(*)::bigint AS row_count FROM "ElektrawebFolioOutbox" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."insertPayload"::jsonb->>'assigneeId' = u.id::text
UNION ALL
SELECT '"ElektrawebFolioOutbox"."insertPayload".inviterUserId' AS metric, COUNT(*)::bigint AS row_count FROM "ElektrawebFolioOutbox" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."insertPayload"::jsonb->>'inviterUserId' = u.id::text
UNION ALL
SELECT '"ElektrawebFolioOutbox"."insertPayload".inviteeUserId' AS metric, COUNT(*)::bigint AS row_count FROM "ElektrawebFolioOutbox" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."insertPayload"::jsonb->>'inviteeUserId' = u.id::text
UNION ALL
SELECT 'clinic_lifecycle_outbox.payload.payload.actorUserId' AS metric, COUNT(*)::bigint AS row_count FROM clinic_lifecycle_outbox t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.payload::jsonb->'payload'->>'actorUserId' = u.id::text
UNION ALL
SELECT 'clinic_lifecycle_outbox.payload.payload.userId' AS metric, COUNT(*)::bigint AS row_count FROM clinic_lifecycle_outbox t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.payload::jsonb->'payload'->>'userId' = u.id::text
UNION ALL
SELECT 'clinic_lifecycle_outbox.payload.payload.createdByUserId' AS metric, COUNT(*)::bigint AS row_count FROM clinic_lifecycle_outbox t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.payload::jsonb->'payload'->>'createdByUserId' = u.id::text
UNION ALL
SELECT 'clinic_lifecycle_outbox.payload.payload.authorUserId' AS metric, COUNT(*)::bigint AS row_count FROM clinic_lifecycle_outbox t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.payload::jsonb->'payload'->>'authorUserId' = u.id::text
UNION ALL
SELECT 'clinic_lifecycle_outbox.payload.payload.ownerId' AS metric, COUNT(*)::bigint AS row_count FROM clinic_lifecycle_outbox t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.payload::jsonb->'payload'->>'ownerId' = u.id::text
UNION ALL
SELECT 'clinic_lifecycle_outbox.payload.payload.assigneeId' AS metric, COUNT(*)::bigint AS row_count FROM clinic_lifecycle_outbox t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.payload::jsonb->'payload'->>'assigneeId' = u.id::text
UNION ALL
SELECT 'clinic_lifecycle_outbox.payload.payload.inviterUserId' AS metric, COUNT(*)::bigint AS row_count FROM clinic_lifecycle_outbox t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.payload::jsonb->'payload'->>'inviterUserId' = u.id::text
UNION ALL
SELECT 'clinic_lifecycle_outbox.payload.payload.inviteeUserId' AS metric, COUNT(*)::bigint AS row_count FROM clinic_lifecycle_outbox t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.payload::jsonb->'payload'->>'inviteeUserId' = u.id::text;
