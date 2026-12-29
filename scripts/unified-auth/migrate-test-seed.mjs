/**
 * Raw SQL seeds (same schema as prisma db push) for migrate integration tests.
 */
const ORCH_UUID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

/** @param {import("pg").Client} client */
export async function seedMismatchedStaffUser(packageDir, client) {
  const orgId = "org-unified-auth-migrate-test";

  if (packageDir === "era-bank") {
    const oldId = "cmigratebank0001";
    const branchId = "cmigratebranch01";
    const roleId = "cmigraterole001";
    await client.query(
      `INSERT INTO "OpsRole" (id, organization_id, code, name, "limitsJson", permissions_json)
       VALUES ($1, $2, 'TEST', 'Test', '{}'::json, '[]')`,
      [roleId, orgId],
    );
    await client.query(
      `INSERT INTO "OpsUser" (id, organization_id, username, "fullName", "branchId", "opsRoleId", control_plane_user_id, "updatedAt")
       VALUES ($1, $2, 'migrateuser', 'Migrate Test', $3, $4, $5::uuid, NOW())`,
      [oldId, orgId, branchId, roleId, ORCH_UUID],
    );
    return { oldId, newId: ORCH_UUID, table: '"OpsUser"', pkCol: "id" };
  }

  if (packageDir === "era-fnb-pos") {
    const roleId = "cmigraterole001";
    const oldId = "cmigrateold000001";
    await client.query(
      `INSERT INTO roles (id, organization_id, code, name, permissions_json)
       VALUES ($1, $2, 'ADMIN', 'Admin', '[]')`,
      [roleId, orgId],
    );
    await client.query(
      `INSERT INTO users (id, organization_id, login, full_name, password_hash, role_id, control_plane_user_id)
       VALUES ($1, $2, 'migrateuser', 'Migrate Test', 'x', $3, $4::uuid)`,
      [oldId, orgId, roleId, ORCH_UUID],
    );
    return { oldId, newId: ORCH_UUID, table: "users", pkCol: "id" };
  }

  if (packageDir === "era-retail-pos") {
    const roleId = "cmigraterole001";
    const oldId = "cmigrateold000001";
    await client.query(
      `INSERT INTO "Role" (id, "organizationId", code, name, "permissionsJson")
       VALUES ($1, $2, 'ADMIN', 'Admin', '[]')`,
      [roleId, orgId],
    );
    await client.query(
      `INSERT INTO "User" (id, "organizationId", login, "fullName", "passwordHash", "roleId", control_plane_user_id, updated_at)
       VALUES ($1, $2, 'migrateuser', 'Migrate Test', 'x', $3, $4::uuid, NOW())`,
      [oldId, orgId, roleId, ORCH_UUID],
    );
    await client.query(
      `INSERT INTO user_logins (id, "organizationId", "userId", login, created_at)
       VALUES ('cmlogin0000001', $1, $2, 'migrateuser', NOW())`,
      [orgId, oldId],
    );
    return { oldId, newId: ORCH_UUID, table: '"User"', pkCol: "id" };
  }

  if (packageDir === "era-hotel-pms") {
    const roleId = "11111111-1111-4111-8111-111111111111";
    const oldId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
    await client.query(
      `INSERT INTO "Role" (id, "organizationId", code, name, "permissionsJson", "isSystem", "permissionCatalogVersion", "createdAt", "updatedAt")
       VALUES ($1::uuid, $2, 'ADMIN', 'Admin', '[]', false, 0, NOW(), NOW())`,
      [roleId, orgId],
    );
    await client.query(
      `INSERT INTO "User" (id, "organizationId", login, "passwordHash", "fullName", "roleId", control_plane_user_id, "updatedAt")
       VALUES ($1::uuid, $2, 'migrateuser', 'x', 'Migrate Test', $3::uuid, $4::uuid, NOW())`,
      [oldId, orgId, roleId, ORCH_UUID],
    );
    return { oldId, newId: ORCH_UUID, table: '"User"', pkCol: "id" };
  }

  if (packageDir === "era-clinic") {
    const roleId = "cmigraterole001";
    const oldId = "cmigrateold000001";
    await client.query(
      `INSERT INTO "Role" (id, "organizationId", code, name, "permissionsJson")
       VALUES ($1, $2, 'ADMIN', 'Admin', '[]')`,
      [roleId, orgId],
    );
    await client.query(
      `INSERT INTO "User" (id, "organizationId", login, "fullName", "passwordHash", "roleId", control_plane_user_id)
       VALUES ($1, $2, 'migrateuser', 'Migrate Test', 'x', $3, $4::uuid)`,
      [oldId, orgId, roleId, ORCH_UUID],
    );
    await client.query(
      `INSERT INTO user_logins (id, "organizationId", "userId", login, created_at)
       VALUES ('cmlogin0000001', $1, $2, 'migrateuser', NOW())`,
      [orgId, oldId],
    );
    return { oldId, newId: ORCH_UUID, table: '"User"', pkCol: "id" };
  }

  // CRM, auto, wholesale, logistics, construction — "User" + organization_id on role/user
  const roleId = "cmigraterole001";
  const oldId = "cmigrateold000001";
  await client.query(
    `INSERT INTO "Role" (id, organization_id, code, name, "permissionsJson")
     VALUES ($1, $2, 'ADMIN', 'Admin', '[]')`,
    [roleId, orgId],
  );
  await client.query(
    `INSERT INTO "User" (id, organization_id, login, "fullName", "passwordHash", "roleId", control_plane_user_id)
     VALUES ($1, $2, 'migrateuser', 'Migrate Test', 'x', $3, $4::uuid)`,
    [oldId, orgId, roleId, ORCH_UUID],
  );

  return { oldId, newId: ORCH_UUID, table: '"User"', pkCol: "id" };
}