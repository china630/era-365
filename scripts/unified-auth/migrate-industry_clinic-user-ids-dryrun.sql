-- industry_clinic dry-run counts (read-only). Connect: industry_clinic
SELECT 'active_users_without_control_plane_user_id' AS metric, COUNT(*)::bigint AS row_count FROM "User" u WHERE u.status = 'ACTIVE' AND u.control_plane_user_id IS NULL
UNION ALL
SELECT 'pk_mismatch' AS metric, COUNT(*)::bigint AS row_count FROM "User" u WHERE u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text
UNION ALL
SELECT '"Visit".paid_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM "Visit" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.paid_by_user_id::text = u.id::text
UNION ALL
SELECT '"LabOrder".cancelled_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM "LabOrder" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.cancelled_by_user_id::text = u.id::text
UNION ALL
SELECT '"LabOrder".paid_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM "LabOrder" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.paid_by_user_id::text = u.id::text
UNION ALL
SELECT '"LabResult".entered_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM "LabResult" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.entered_by_user_id::text = u.id::text
UNION ALL
SELECT '"LabResult".recalled_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM "LabResult" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.recalled_by_user_id::text = u.id::text
UNION ALL
SELECT '"ClinicalEpisode".no_package_confirmed_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM "ClinicalEpisode" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.no_package_confirmed_by_user_id::text = u.id::text
UNION ALL
SELECT 'walk_in_parties.created_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM walk_in_parties t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.created_by_user_id::text = u.id::text
UNION ALL
SELECT 'episode_care_doctor.assigned_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM episode_care_doctor t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.assigned_by_user_id::text = u.id::text
UNION ALL
SELECT '"ClinicalComplaint".recorded_by_practitioner_id' AS metric, COUNT(*)::bigint AS row_count FROM "ClinicalComplaint" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.recorded_by_practitioner_id::text = u.id::text
UNION ALL
SELECT '"ClinicalDiagnosis".recorded_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM "ClinicalDiagnosis" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.recorded_by_user_id::text = u.id::text
UNION ALL
SELECT '"ClinicalDiagnosis".recorded_by_practitioner_id' AS metric, COUNT(*)::bigint AS row_count FROM "ClinicalDiagnosis" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.recorded_by_practitioner_id::text = u.id::text
UNION ALL
SELECT '"VisitDiagnosis".recorded_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM "VisitDiagnosis" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.recorded_by_user_id::text = u.id::text
UNION ALL
SELECT '"AdmissionDiagnosis".recorded_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM "AdmissionDiagnosis" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.recorded_by_user_id::text = u.id::text
UNION ALL
SELECT 'staff_duty_roster.approved_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM staff_duty_roster t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.approved_by_user_id::text = u.id::text
UNION ALL
SELECT 'staff_duty_day_override.created_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM staff_duty_day_override t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.created_by_user_id::text = u.id::text
UNION ALL
SELECT '"VisitDiscountAudit"."approvedBy"' AS metric, COUNT(*)::bigint AS row_count FROM "VisitDiscountAudit" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."approvedBy"::text = u.id::text
UNION ALL
SELECT '"ProcedureOrder".paid_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM "ProcedureOrder" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.paid_by_user_id::text = u.id::text
UNION ALL
SELECT '"ProcedureOrder".confirmed_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM "ProcedureOrder" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.confirmed_by_user_id::text = u.id::text
UNION ALL
SELECT '"ProcedureOrder".checked_in_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM "ProcedureOrder" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.checked_in_by_user_id::text = u.id::text
UNION ALL
SELECT '"ProcedureOrder".completed_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM "ProcedureOrder" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.completed_by_user_id::text = u.id::text
UNION ALL
SELECT '"ProcedureOrder".no_show_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM "ProcedureOrder" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.no_show_by_user_id::text = u.id::text
UNION ALL
SELECT '"ProcedureOrder".cancelled_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM "ProcedureOrder" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.cancelled_by_user_id::text = u.id::text
UNION ALL
SELECT 'inpatient_movement.by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM inpatient_movement t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.by_user_id::text = u.id::text
UNION ALL
SELECT 'vital_sign.by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM vital_sign t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.by_user_id::text = u.id::text
UNION ALL
SELECT 'risk_assessment.by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM risk_assessment t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.by_user_id::text = u.id::text
UNION ALL
SELECT 'order_administration.given_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM order_administration t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.given_by_user_id::text = u.id::text
UNION ALL
SELECT '"ClinicalNote".signed_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM "ClinicalNote" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.signed_by_user_id::text = u.id::text
UNION ALL
SELECT '"ClinicShift".opened_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM "ClinicShift" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.opened_by_user_id::text = u.id::text
UNION ALL
SELECT '"ClinicShift".closed_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM "ClinicShift" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.closed_by_user_id::text = u.id::text
UNION ALL
SELECT '"ClinicReceipt".voided_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM "ClinicReceipt" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.voided_by_user_id::text = u.id::text
UNION ALL
SELECT 'satellite_audit_logs.user_id' AS metric, COUNT(*)::bigint AS row_count FROM satellite_audit_logs t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.user_id::text = u.id::text
UNION ALL
SELECT 'satellite_audit_log_archives.user_id' AS metric, COUNT(*)::bigint AS row_count FROM satellite_audit_log_archives t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.user_id::text = u.id::text
UNION ALL
SELECT 'lis_connector.created_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM lis_connector t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.created_by_user_id::text = u.id::text
UNION ALL
SELECT 'lis_connector.requested_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM lis_connector t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.requested_by_user_id::text = u.id::text
UNION ALL
SELECT 'lis_connector.approved_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM lis_connector t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.approved_by_user_id::text = u.id::text
UNION ALL
SELECT 'lis_connector.rejected_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM lis_connector t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.rejected_by_user_id::text = u.id::text
UNION ALL
SELECT 'lis_profile_suggestion.reviewed_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM lis_profile_suggestion t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.reviewed_by_user_id::text = u.id::text
UNION ALL
SELECT 'lab_specimen.collected_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM lab_specimen t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.collected_by_user_id::text = u.id::text
UNION ALL
SELECT 'lis_print_job.requested_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM lis_print_job t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.requested_by_user_id::text = u.id::text
UNION ALL
SELECT 'lab_raw_result.entered_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM lab_raw_result t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.entered_by_user_id::text = u.id::text
UNION ALL
SELECT 'lab_raw_result.edited_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM lab_raw_result t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.edited_by_user_id::text = u.id::text
UNION ALL
SELECT 'lab_raw_result.closed_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM lab_raw_result t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.closed_by_user_id::text = u.id::text
UNION ALL
SELECT 'lis_unmatched_item.closed_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM lis_unmatched_item t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.closed_by_user_id::text = u.id::text
UNION ALL
SELECT 'lis_unmatched_event.by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM lis_unmatched_event t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.by_user_id::text = u.id::text
UNION ALL
SELECT 'prescription.issued_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM prescription t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.issued_by_user_id::text = u.id::text
UNION ALL
SELECT 'ambulatory_care_plans.created_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM ambulatory_care_plans t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.created_by_user_id::text = u.id::text
UNION ALL
SELECT 'diet_assignments.assigned_by_practitioner_id' AS metric, COUNT(*)::bigint AS row_count FROM diet_assignments t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.assigned_by_practitioner_id::text = u.id::text
UNION ALL
SELECT 'group_holds.created_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM group_holds t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.created_by_user_id::text = u.id::text
UNION ALL
SELECT 'group_holds.updated_by_user_id' AS metric, COUNT(*)::bigint AS row_count FROM group_holds t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.updated_by_user_id::text = u.id::text
UNION ALL
SELECT '"ProgramInstance".entitlement_snapshot.actorUserId' AS metric, COUNT(*)::bigint AS row_count FROM "ProgramInstance" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.entitlement_snapshot::jsonb->>'actorUserId' = u.id::text
UNION ALL
SELECT '"ProgramInstance".entitlement_snapshot.userId' AS metric, COUNT(*)::bigint AS row_count FROM "ProgramInstance" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.entitlement_snapshot::jsonb->>'userId' = u.id::text
UNION ALL
SELECT '"ProgramInstance".entitlement_snapshot.createdByUserId' AS metric, COUNT(*)::bigint AS row_count FROM "ProgramInstance" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.entitlement_snapshot::jsonb->>'createdByUserId' = u.id::text
UNION ALL
SELECT '"ProgramInstance".entitlement_snapshot.authorUserId' AS metric, COUNT(*)::bigint AS row_count FROM "ProgramInstance" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.entitlement_snapshot::jsonb->>'authorUserId' = u.id::text
UNION ALL
SELECT '"ProgramInstance".entitlement_snapshot.ownerId' AS metric, COUNT(*)::bigint AS row_count FROM "ProgramInstance" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.entitlement_snapshot::jsonb->>'ownerId' = u.id::text
UNION ALL
SELECT '"ProgramInstance".entitlement_snapshot.assigneeId' AS metric, COUNT(*)::bigint AS row_count FROM "ProgramInstance" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.entitlement_snapshot::jsonb->>'assigneeId' = u.id::text
UNION ALL
SELECT '"ProgramInstance".entitlement_snapshot.inviterUserId' AS metric, COUNT(*)::bigint AS row_count FROM "ProgramInstance" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.entitlement_snapshot::jsonb->>'inviterUserId' = u.id::text
UNION ALL
SELECT '"ProgramInstance".entitlement_snapshot.inviteeUserId' AS metric, COUNT(*)::bigint AS row_count FROM "ProgramInstance" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.entitlement_snapshot::jsonb->>'inviteeUserId' = u.id::text
UNION ALL
SELECT '"ProcedureOrder".physio_fields.actorUserId' AS metric, COUNT(*)::bigint AS row_count FROM "ProcedureOrder" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.physio_fields::jsonb->>'actorUserId' = u.id::text
UNION ALL
SELECT '"ProcedureOrder".physio_fields.userId' AS metric, COUNT(*)::bigint AS row_count FROM "ProcedureOrder" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.physio_fields::jsonb->>'userId' = u.id::text
UNION ALL
SELECT '"ProcedureOrder".physio_fields.createdByUserId' AS metric, COUNT(*)::bigint AS row_count FROM "ProcedureOrder" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.physio_fields::jsonb->>'createdByUserId' = u.id::text
UNION ALL
SELECT '"ProcedureOrder".physio_fields.authorUserId' AS metric, COUNT(*)::bigint AS row_count FROM "ProcedureOrder" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.physio_fields::jsonb->>'authorUserId' = u.id::text
UNION ALL
SELECT '"ProcedureOrder".physio_fields.ownerId' AS metric, COUNT(*)::bigint AS row_count FROM "ProcedureOrder" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.physio_fields::jsonb->>'ownerId' = u.id::text
UNION ALL
SELECT '"ProcedureOrder".physio_fields.assigneeId' AS metric, COUNT(*)::bigint AS row_count FROM "ProcedureOrder" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.physio_fields::jsonb->>'assigneeId' = u.id::text
UNION ALL
SELECT '"ProcedureOrder".physio_fields.inviterUserId' AS metric, COUNT(*)::bigint AS row_count FROM "ProcedureOrder" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.physio_fields::jsonb->>'inviterUserId' = u.id::text
UNION ALL
SELECT '"ProcedureOrder".physio_fields.inviteeUserId' AS metric, COUNT(*)::bigint AS row_count FROM "ProcedureOrder" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.physio_fields::jsonb->>'inviteeUserId' = u.id::text
UNION ALL
SELECT '"ClinicReceipt"."fiscalMetadata".actorUserId' AS metric, COUNT(*)::bigint AS row_count FROM "ClinicReceipt" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."fiscalMetadata"::jsonb->>'actorUserId' = u.id::text
UNION ALL
SELECT '"ClinicReceipt"."fiscalMetadata".userId' AS metric, COUNT(*)::bigint AS row_count FROM "ClinicReceipt" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."fiscalMetadata"::jsonb->>'userId' = u.id::text
UNION ALL
SELECT '"ClinicReceipt"."fiscalMetadata".createdByUserId' AS metric, COUNT(*)::bigint AS row_count FROM "ClinicReceipt" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."fiscalMetadata"::jsonb->>'createdByUserId' = u.id::text
UNION ALL
SELECT '"ClinicReceipt"."fiscalMetadata".authorUserId' AS metric, COUNT(*)::bigint AS row_count FROM "ClinicReceipt" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."fiscalMetadata"::jsonb->>'authorUserId' = u.id::text
UNION ALL
SELECT '"ClinicReceipt"."fiscalMetadata".ownerId' AS metric, COUNT(*)::bigint AS row_count FROM "ClinicReceipt" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."fiscalMetadata"::jsonb->>'ownerId' = u.id::text
UNION ALL
SELECT '"ClinicReceipt"."fiscalMetadata".assigneeId' AS metric, COUNT(*)::bigint AS row_count FROM "ClinicReceipt" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."fiscalMetadata"::jsonb->>'assigneeId' = u.id::text
UNION ALL
SELECT '"ClinicReceipt"."fiscalMetadata".inviterUserId' AS metric, COUNT(*)::bigint AS row_count FROM "ClinicReceipt" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."fiscalMetadata"::jsonb->>'inviterUserId' = u.id::text
UNION ALL
SELECT '"ClinicReceipt"."fiscalMetadata".inviteeUserId' AS metric, COUNT(*)::bigint AS row_count FROM "ClinicReceipt" t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t."fiscalMetadata"::jsonb->>'inviteeUserId' = u.id::text
UNION ALL
SELECT 'ambulatory_care_plans.stages_json.actorUserId' AS metric, COUNT(*)::bigint AS row_count FROM ambulatory_care_plans t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.stages_json::jsonb->>'actorUserId' = u.id::text
UNION ALL
SELECT 'ambulatory_care_plans.stages_json.userId' AS metric, COUNT(*)::bigint AS row_count FROM ambulatory_care_plans t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.stages_json::jsonb->>'userId' = u.id::text
UNION ALL
SELECT 'ambulatory_care_plans.stages_json.createdByUserId' AS metric, COUNT(*)::bigint AS row_count FROM ambulatory_care_plans t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.stages_json::jsonb->>'createdByUserId' = u.id::text
UNION ALL
SELECT 'ambulatory_care_plans.stages_json.authorUserId' AS metric, COUNT(*)::bigint AS row_count FROM ambulatory_care_plans t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.stages_json::jsonb->>'authorUserId' = u.id::text
UNION ALL
SELECT 'ambulatory_care_plans.stages_json.ownerId' AS metric, COUNT(*)::bigint AS row_count FROM ambulatory_care_plans t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.stages_json::jsonb->>'ownerId' = u.id::text
UNION ALL
SELECT 'ambulatory_care_plans.stages_json.assigneeId' AS metric, COUNT(*)::bigint AS row_count FROM ambulatory_care_plans t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.stages_json::jsonb->>'assigneeId' = u.id::text
UNION ALL
SELECT 'ambulatory_care_plans.stages_json.inviterUserId' AS metric, COUNT(*)::bigint AS row_count FROM ambulatory_care_plans t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.stages_json::jsonb->>'inviterUserId' = u.id::text
UNION ALL
SELECT 'ambulatory_care_plans.stages_json.inviteeUserId' AS metric, COUNT(*)::bigint AS row_count FROM ambulatory_care_plans t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.stages_json::jsonb->>'inviteeUserId' = u.id::text
UNION ALL
SELECT 'group_holds.windows_json.actorUserId' AS metric, COUNT(*)::bigint AS row_count FROM group_holds t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.windows_json::jsonb->>'actorUserId' = u.id::text
UNION ALL
SELECT 'group_holds.windows_json.userId' AS metric, COUNT(*)::bigint AS row_count FROM group_holds t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.windows_json::jsonb->>'userId' = u.id::text
UNION ALL
SELECT 'group_holds.windows_json.createdByUserId' AS metric, COUNT(*)::bigint AS row_count FROM group_holds t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.windows_json::jsonb->>'createdByUserId' = u.id::text
UNION ALL
SELECT 'group_holds.windows_json.authorUserId' AS metric, COUNT(*)::bigint AS row_count FROM group_holds t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.windows_json::jsonb->>'authorUserId' = u.id::text
UNION ALL
SELECT 'group_holds.windows_json.ownerId' AS metric, COUNT(*)::bigint AS row_count FROM group_holds t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.windows_json::jsonb->>'ownerId' = u.id::text
UNION ALL
SELECT 'group_holds.windows_json.assigneeId' AS metric, COUNT(*)::bigint AS row_count FROM group_holds t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.windows_json::jsonb->>'assigneeId' = u.id::text
UNION ALL
SELECT 'group_holds.windows_json.inviterUserId' AS metric, COUNT(*)::bigint AS row_count FROM group_holds t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.windows_json::jsonb->>'inviterUserId' = u.id::text
UNION ALL
SELECT 'group_holds.windows_json.inviteeUserId' AS metric, COUNT(*)::bigint AS row_count FROM group_holds t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.windows_json::jsonb->>'inviteeUserId' = u.id::text
UNION ALL
SELECT 'group_holds.procedure_type_ids.actorUserId' AS metric, COUNT(*)::bigint AS row_count FROM group_holds t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.procedure_type_ids::jsonb->>'actorUserId' = u.id::text
UNION ALL
SELECT 'group_holds.procedure_type_ids.userId' AS metric, COUNT(*)::bigint AS row_count FROM group_holds t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.procedure_type_ids::jsonb->>'userId' = u.id::text
UNION ALL
SELECT 'group_holds.procedure_type_ids.createdByUserId' AS metric, COUNT(*)::bigint AS row_count FROM group_holds t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.procedure_type_ids::jsonb->>'createdByUserId' = u.id::text
UNION ALL
SELECT 'group_holds.procedure_type_ids.authorUserId' AS metric, COUNT(*)::bigint AS row_count FROM group_holds t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.procedure_type_ids::jsonb->>'authorUserId' = u.id::text
UNION ALL
SELECT 'group_holds.procedure_type_ids.ownerId' AS metric, COUNT(*)::bigint AS row_count FROM group_holds t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.procedure_type_ids::jsonb->>'ownerId' = u.id::text
UNION ALL
SELECT 'group_holds.procedure_type_ids.assigneeId' AS metric, COUNT(*)::bigint AS row_count FROM group_holds t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.procedure_type_ids::jsonb->>'assigneeId' = u.id::text
UNION ALL
SELECT 'group_holds.procedure_type_ids.inviterUserId' AS metric, COUNT(*)::bigint AS row_count FROM group_holds t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.procedure_type_ids::jsonb->>'inviterUserId' = u.id::text
UNION ALL
SELECT 'group_holds.procedure_type_ids.inviteeUserId' AS metric, COUNT(*)::bigint AS row_count FROM group_holds t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.procedure_type_ids::jsonb->>'inviteeUserId' = u.id::text
UNION ALL
SELECT 'group_holds.resource_ids.actorUserId' AS metric, COUNT(*)::bigint AS row_count FROM group_holds t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.resource_ids::jsonb->>'actorUserId' = u.id::text
UNION ALL
SELECT 'group_holds.resource_ids.userId' AS metric, COUNT(*)::bigint AS row_count FROM group_holds t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.resource_ids::jsonb->>'userId' = u.id::text
UNION ALL
SELECT 'group_holds.resource_ids.createdByUserId' AS metric, COUNT(*)::bigint AS row_count FROM group_holds t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.resource_ids::jsonb->>'createdByUserId' = u.id::text
UNION ALL
SELECT 'group_holds.resource_ids.authorUserId' AS metric, COUNT(*)::bigint AS row_count FROM group_holds t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.resource_ids::jsonb->>'authorUserId' = u.id::text
UNION ALL
SELECT 'group_holds.resource_ids.ownerId' AS metric, COUNT(*)::bigint AS row_count FROM group_holds t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.resource_ids::jsonb->>'ownerId' = u.id::text
UNION ALL
SELECT 'group_holds.resource_ids.assigneeId' AS metric, COUNT(*)::bigint AS row_count FROM group_holds t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.resource_ids::jsonb->>'assigneeId' = u.id::text
UNION ALL
SELECT 'group_holds.resource_ids.inviterUserId' AS metric, COUNT(*)::bigint AS row_count FROM group_holds t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.resource_ids::jsonb->>'inviterUserId' = u.id::text
UNION ALL
SELECT 'group_holds.resource_ids.inviteeUserId' AS metric, COUNT(*)::bigint AS row_count FROM group_holds t JOIN "User" u ON u.control_plane_user_id IS NOT NULL AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text AND t.resource_ids::jsonb->>'inviteeUserId' = u.id::text;
