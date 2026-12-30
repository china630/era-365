-- era_orchestrator workforce dry-run for satellite_key=industry_construction (requires _auth_user_id_map loaded from industry_construction export)
SELECT 'workforce_assignments.local_satellite_user_id' AS metric, COUNT(*)::bigint AS row_count
FROM workforce_assignments w
JOIN _auth_user_id_map m ON w.satellite_user_id = m.old_id
WHERE w.satellite_key = 'industry_construction'
UNION ALL
SELECT 'workforce_role_bindings.local_satellite_user_id' AS metric, COUNT(*)::bigint AS row_count
FROM workforce_role_bindings w
JOIN _auth_user_id_map m ON w.satellite_user_id = m.old_id
WHERE w.satellite_key = 'industry_construction';
