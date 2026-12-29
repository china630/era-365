-- industry_clinic dry-run counts (read-only). Connect: industry_clinic
SELECT 'users_pk_mismatch' AS metric, COUNT(*)::bigint AS row_count FROM users u WHERE u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text
UNION ALL
SELECT '"Visit".paid_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM "Visit" t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.paid_by_user_id::text = u.id::text
UNION ALL
SELECT '"LabOrder".cancelled_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM "LabOrder" t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.cancelled_by_user_id::text = u.id::text
UNION ALL
SELECT '"LabOrder".paid_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM "LabOrder" t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.paid_by_user_id::text = u.id::text
UNION ALL
SELECT '"LabResult".entered_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM "LabResult" t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.entered_by_user_id::text = u.id::text
UNION ALL
SELECT '"LabResult".recalled_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM "LabResult" t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.recalled_by_user_id::text = u.id::text
UNION ALL
SELECT '"ClinicalEpisode".no_package_confirmed_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM "ClinicalEpisode" t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.no_package_confirmed_by_user_id::text = u.id::text
UNION ALL
SELECT 'walk_in_parties.created_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM walk_in_parties t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.created_by_user_id::text = u.id::text
UNION ALL
SELECT 'episode_care_doctor.assigned_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM episode_care_doctor t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.assigned_by_user_id::text = u.id::text
UNION ALL
SELECT '"ClinicalComplaint".recorded_by_practitioner_id' AS metric, COUNT(*)::bigint AS row_count FROM "ClinicalComplaint" t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.recorded_by_practitioner_id::text = u.id::text
UNION ALL
SELECT '"ClinicalDiagnosis".recorded_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM "ClinicalDiagnosis" t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.recorded_by_user_id::text = u.id::text
UNION ALL
SELECT '"ClinicalDiagnosis".recorded_by_practitioner_id' AS metric, COUNT(*)::bigint AS row_count FROM "ClinicalDiagnosis" t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.recorded_by_practitioner_id::text = u.id::text
UNION ALL
SELECT '"VisitDiagnosis".recorded_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM "VisitDiagnosis" t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.recorded_by_user_id::text = u.id::text
UNION ALL
SELECT '"AdmissionDiagnosis".recorded_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM "AdmissionDiagnosis" t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.recorded_by_user_id::text = u.id::text
UNION ALL
SELECT 'staff_duty_roster.approved_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM staff_duty_roster t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.approved_by_user_id::text = u.id::text
UNION ALL
SELECT 'staff_duty_day_override.created_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM staff_duty_day_override t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.created_by_user_id::text = u.id::text
UNION ALL
SELECT '"VisitDiscountAudit".approved_by' AS metric, COUNT(*)::bigint AS row_count FROM "VisitDiscountAudit" t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.approved_by::text = u.id::text
UNION ALL
SELECT '"ProcedureOrder".paid_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM "ProcedureOrder" t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.paid_by_user_id::text = u.id::text
UNION ALL
SELECT '"ProcedureOrder".confirmed_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM "ProcedureOrder" t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.confirmed_by_user_id::text = u.id::text
UNION ALL
SELECT '"ProcedureOrder".checked_in_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM "ProcedureOrder" t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.checked_in_by_user_id::text = u.id::text
UNION ALL
SELECT '"ProcedureOrder".completed_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM "ProcedureOrder" t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.completed_by_user_id::text = u.id::text
UNION ALL
SELECT '"ProcedureOrder".no_show_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM "ProcedureOrder" t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.no_show_by_user_id::text = u.id::text
UNION ALL
SELECT '"ProcedureOrder".cancelled_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM "ProcedureOrder" t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.cancelled_by_user_id::text = u.id::text
UNION ALL
SELECT 'inpatient_movement.by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM inpatient_movement t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.by_user_id::text = u.id::text
UNION ALL
SELECT 'vital_sign.by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM vital_sign t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.by_user_id::text = u.id::text
UNION ALL
SELECT 'risk_assessment.by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM risk_assessment t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.by_user_id::text = u.id::text
UNION ALL
SELECT 'order_administration.given_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM order_administration t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.given_by_user_id::text = u.id::text
UNION ALL
SELECT '"ClinicalNote".signed_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM "ClinicalNote" t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.signed_by_user_id::text = u.id::text
UNION ALL
SELECT '"ClinicShift".opened_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM "ClinicShift" t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.opened_by_user_id::text = u.id::text
UNION ALL
SELECT '"ClinicShift".closed_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM "ClinicShift" t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.closed_by_user_id::text = u.id::text
UNION ALL
SELECT '"ClinicReceipt".voided_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM "ClinicReceipt" t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.voided_by_user_id::text = u.id::text
UNION ALL
SELECT 'satellite_audit_logs.user_id' AS metric, COUNT(*)::bigint AS row_count FROM satellite_audit_logs t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.user_id::text = u.id::text
UNION ALL
SELECT 'satellite_audit_log_archives.user_id' AS metric, COUNT(*)::bigint AS row_count FROM satellite_audit_log_archives t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.user_id::text = u.id::text
UNION ALL
SELECT 'lis_connector.created_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM lis_connector t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.created_by_user_id::text = u.id::text
UNION ALL
SELECT 'lis_connector.requested_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM lis_connector t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.requested_by_user_id::text = u.id::text
UNION ALL
SELECT 'lis_connector.approved_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM lis_connector t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.approved_by_user_id::text = u.id::text
UNION ALL
SELECT 'lis_connector.rejected_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM lis_connector t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.rejected_by_user_id::text = u.id::text
UNION ALL
SELECT 'lis_profile_suggestion.reviewed_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM lis_profile_suggestion t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.reviewed_by_user_id::text = u.id::text
UNION ALL
SELECT 'lab_specimen.collected_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM lab_specimen t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.collected_by_user_id::text = u.id::text
UNION ALL
SELECT 'lis_print_job.requested_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM lis_print_job t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.requested_by_user_id::text = u.id::text
UNION ALL
SELECT 'lab_raw_result.entered_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM lab_raw_result t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.entered_by_user_id::text = u.id::text
UNION ALL
SELECT 'lab_raw_result.edited_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM lab_raw_result t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.edited_by_user_id::text = u.id::text
UNION ALL
SELECT 'lab_raw_result.closed_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM lab_raw_result t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.closed_by_user_id::text = u.id::text
UNION ALL
SELECT 'lis_unmatched_item.closed_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM lis_unmatched_item t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.closed_by_user_id::text = u.id::text
UNION ALL
SELECT 'lis_unmatched_event.by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM lis_unmatched_event t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.by_user_id::text = u.id::text
UNION ALL
SELECT 'prescription.issued_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM prescription t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.issued_by_user_id::text = u.id::text
UNION ALL
SELECT 'ambulatory_care_plans.created_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM ambulatory_care_plans t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.created_by_user_id::text = u.id::text
UNION ALL
SELECT 'diet_assignments.assigned_by_practitioner_id' AS metric, COUNT(*)::bigint AS row_count FROM diet_assignments t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.assigned_by_practitioner_id::text = u.id::text
UNION ALL
SELECT 'group_holds.created_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM group_holds t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.created_by_user_id::text = u.id::text
UNION ALL
SELECT 'group_holds.updated_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM group_holds t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.updated_by_user_id::text = u.id::text
UNION ALL
SELECT '"Practitioner".user_id' AS metric, COUNT(*)::bigint AS row_count FROM "Practitioner" t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.user_id::text = u.id::text
UNION ALL
SELECT 'user_logins.user_id' AS metric, COUNT(*)::bigint AS row_count FROM user_logins t JOIN users u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.user_id::text = u.id::text;
