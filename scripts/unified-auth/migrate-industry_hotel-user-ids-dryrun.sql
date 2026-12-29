-- industry_hotel dry-run counts (read-only). Connect: industry_hotel
SELECT 'users_pk_mismatch' AS metric, COUNT(*)::bigint AS row_count FROM User u WHERE u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text
UNION ALL
SELECT '"Reservation".paid_by' AS metric, COUNT(*)::bigint AS row_count FROM "Reservation" t JOIN User u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.paid_by::text = u.id::text
UNION ALL
SELECT '"GuestBookingRequest".created_by_token_hash' AS metric, COUNT(*)::bigint AS row_count FROM "GuestBookingRequest" t JOIN User u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.created_by_token_hash::text = u.id::text
UNION ALL
SELECT '"ReservationCommercialPeriod".created_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM "ReservationCommercialPeriod" t JOIN User u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.created_by_user_id::text = u.id::text
UNION ALL
SELECT '"RoomChangePlan".created_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM "RoomChangePlan" t JOIN User u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.created_by_user_id::text = u.id::text
UNION ALL
SELECT '"LaundryTicket".posted_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM "LaundryTicket" t JOIN User u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.posted_by_user_id::text = u.id::text
UNION ALL
SELECT '"FolioPayment".created_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM "FolioPayment" t JOIN User u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.created_by_user_id::text = u.id::text
UNION ALL
SELECT '"GuestDebtEntry".created_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM "GuestDebtEntry" t JOIN User u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.created_by_user_id::text = u.id::text
UNION ALL
SELECT '"GuestDebtPayment".created_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM "GuestDebtPayment" t JOIN User u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.created_by_user_id::text = u.id::text
UNION ALL
SELECT '"HotelPaymentProviderConfig".updated_by' AS metric, COUNT(*)::bigint AS row_count FROM "HotelPaymentProviderConfig" t JOIN User u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.updated_by::text = u.id::text
UNION ALL
SELECT '"HotelPaymentIntent".created_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM "HotelPaymentIntent" t JOIN User u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.created_by_user_id::text = u.id::text
UNION ALL
SELECT '"HotelYearBoundary".actor_user_id' AS metric, COUNT(*)::bigint AS row_count FROM "HotelYearBoundary" t JOIN User u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.actor_user_id::text = u.id::text
UNION ALL
SELECT '"MaintenanceWorkOrder".assignee_id' AS metric, COUNT(*)::bigint AS row_count FROM "MaintenanceWorkOrder" t JOIN User u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.assignee_id::text = u.id::text
UNION ALL
SELECT '"HotelServiceTask".assignee_id' AS metric, COUNT(*)::bigint AS row_count FROM "HotelServiceTask" t JOIN User u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.assignee_id::text = u.id::text
UNION ALL
SELECT '"HotelServiceTask".created_by' AS metric, COUNT(*)::bigint AS row_count FROM "HotelServiceTask" t JOIN User u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.created_by::text = u.id::text
UNION ALL
SELECT '"QuotaChange".user_id' AS metric, COUNT(*)::bigint AS row_count FROM "QuotaChange" t JOIN User u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.user_id::text = u.id::text
UNION ALL
SELECT 'satellite_audit_logs.user_id' AS metric, COUNT(*)::bigint AS row_count FROM satellite_audit_logs t JOIN User u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.user_id::text = u.id::text
UNION ALL
SELECT '"RatePlanSellVersion".created_by_id' AS metric, COUNT(*)::bigint AS row_count FROM "RatePlanSellVersion" t JOIN User u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.created_by_id::text = u.id::text
UNION ALL
SELECT '"PricingComponentVersion".created_by_id' AS metric, COUNT(*)::bigint AS row_count FROM "PricingComponentVersion" t JOIN User u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.created_by_id::text = u.id::text
UNION ALL
SELECT '"HotelApiKey".created_by' AS metric, COUNT(*)::bigint AS row_count FROM "HotelApiKey" t JOIN User u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.created_by::text = u.id::text
UNION ALL
SELECT '"UserLogin".user_id' AS metric, COUNT(*)::bigint AS row_count FROM "UserLogin" t JOIN User u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.user_id::text = u.id::text;
