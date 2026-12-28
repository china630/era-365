/**
 * Isolated Postgres cutover: dry-run, apply, re-apply idempotency.
 * STAFF_MIGRATE_CUTOVER_INTEGRATION=1 and STAFF_MIGRATE_CUTOVER_DATABASE_URL (empty DB) or DATABASE_URL.
 */
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import pg from "pg";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const enabled = process.env.STAFF_MIGRATE_CUTOVER_INTEGRATION === "1";
const baseUrl =
  process.env.STAFF_MIGRATE_CUTOVER_DATABASE_URL?.trim() ||
  process.env.DATABASE_URL?.trim();

const orchDir = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const orgId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

function runMigrate(env, args) {
  const bundle = resolve(orchDir, "scripts/dist/migrate-staff-credentials-from-satellites.cjs");
  return spawnSync(process.execPath, [bundle, ...args], {
    cwd: orchDir,
    env: { ...process.env, ...env },
    encoding: "utf8",
  });
}

function withSchema(url, schema) {
  const u = new URL(url.replace(/^postgresql:/, "postgres:"));
  u.searchParams.set("schema", schema);
  u.searchParams.set("options", `-c search_path=${schema},public`);
  return u.toString().replace(/^postgres:/, "postgresql:");
}

describe("staff-migrate cutover integration", { skip: !enabled || !baseUrl }, () => {
  /** @type {import("pg").Pool} */
  let pool;
  let orchUrl;
  let satUrl;

  before(async () => {
    pool = new pg.Pool({ connectionString: baseUrl });
    await pool.query(`CREATE SCHEMA IF NOT EXISTS staff_cutover_sat`);
    await pool.query(`DROP TABLE IF EXISTS staff_cutover_sat."User" CASCADE`);
    await pool.query(`DROP TABLE IF EXISTS staff_cutover_sat."Role" CASCADE`);
    await pool.query(`
      CREATE TABLE staff_cutover_sat."Role" (
        id text PRIMARY KEY,
        "organizationId" uuid NOT NULL,
        code text NOT NULL
      );
      CREATE TABLE staff_cutover_sat."User" (
        id text PRIMARY KEY,
        "organizationId" uuid NOT NULL,
        login text NOT NULL,
        email text,
        phone text,
        "passwordHash" text NOT NULL,
        status text NOT NULL,
        control_plane_user_id uuid,
        cp_employment_id text,
        "roleId" text
      );
    `);

    await pool.query(
      `DELETE FROM user_staff_satellite_imports WHERE label LIKE 'satellite:industry_clinic:%'`,
    );
    await pool.query(
      `DELETE FROM user_staff_login_aliases WHERE organization_id = $1`,
      [orgId],
    );
    await pool.query(
      `DELETE FROM users WHERE email LIKE '%staff.era365.internal' AND id NOT IN ($1, $2)`,
      [
        "74f4397c-21e3-43ad-bb9f-74cc7b0faa6d",
        "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
      ],
    );
    await pool.query(
      `DELETE FROM user_staff_satellite_imports WHERE user_id IN (
        SELECT id FROM users WHERE email LIKE '%@example.test'
      )`,
    );
    await pool.query(
      `DELETE FROM organization_memberships WHERE organization_id = $1`,
      [orgId],
    );
    await pool.query(`DELETE FROM users WHERE email LIKE '%@example.test'`);
    await pool.query(`DELETE FROM organizations WHERE id = $1`, [orgId]);
    await pool.query(
      `INSERT INTO organizations (id, name, public_org_number, created_at, updated_at)
       VALUES ($1, 'cutover-test-org', 909091, now(), now())
       ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name`,
      [orgId],
    );

    const orchUserConflict = "74f4397c-21e3-43ad-bb9f-74cc7b0faa6d";
    await pool.query(
      `INSERT INTO users (id, email, password_hash, staff_credential_class, created_at, updated_at)
       VALUES ($1, 'fb.manager@example.test', 'orch-primary-hash', 'STAFF', now(), now())
       ON CONFLICT (id) DO UPDATE SET password_hash = EXCLUDED.password_hash`,
      [orchUserConflict],
    );
    await pool.query(
      `INSERT INTO organization_memberships (user_id, organization_id, role)
       VALUES ($1, $2, 'USER')
       ON CONFLICT DO NOTHING`,
      [orchUserConflict, orgId],
    );

    const ssoUserId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
    await pool.query(
      `INSERT INTO users (id, email, password_hash, created_at, updated_at)
       VALUES ($1, 'sso.waiter@example.test', 'orch-sso-password', now(), now())
       ON CONFLICT (id) DO UPDATE SET password_hash = EXCLUDED.password_hash`,
      [ssoUserId],
    );
    await pool.query(
      `INSERT INTO organization_memberships (user_id, organization_id, role)
       VALUES ($1, $2, 'USER')
       ON CONFLICT DO NOTHING`,
      [ssoUserId, orgId],
    );

    await pool.query(`
      INSERT INTO staff_cutover_sat."Role" (id, "organizationId", code)
        VALUES ('role_fb', '${orgId}', 'FB_MANAGER');
      DELETE FROM staff_cutover_sat."User";
      INSERT INTO staff_cutover_sat."User" (id, "organizationId", login, email, "passwordHash", status, control_plane_user_id, "roleId")
        VALUES
        ('local_nurse', '${orgId}', 'nurse01', NULL, 'local-pin-hash', 'ACTIVE', NULL, NULL),
        ('sso_waiter', '${orgId}', 'waiter-login', 'sso.waiter@example.test', 'sso:no-password', 'ACTIVE', NULL, NULL),
        ('fb_mgr', '${orgId}', 'fbmgr', 'fb.manager@example.test', 'satellite-other-hash', 'ACTIVE',
          '${orchUserConflict}', 'role_fb');
    `);

    orchUrl = baseUrl;
    satUrl = withSchema(baseUrl, "staff_cutover_sat");
  });

  after(async () => {
    await pool?.end();
  });

  it("dry-run, apply, and re-apply stay idempotent on passwords", async () => {
    const env = {
      DATABASE_URL: orchUrl,
      STAFF_MIGRATE_SATELLITE_DATABASE_URL: satUrl,
      STAFF_MIGRATE_SATELLITE_KEY: "industry_clinic",
      STAFF_MIGRATE_CONFLICT_RESOLUTION:
        "keep-orch-password:satellite:industry_clinic:fb_mgr:74f4397c-21e3-43ad-bb9f-74cc7b0faa6d",
    };
    const dry = runMigrate(env, ["--dry-run"]);
    assert.equal(dry.status, 0, dry.stderr || dry.stdout);

    const apply1 = runMigrate(env, ["--apply"]);
    assert.equal(apply1.status, 0, apply1.stderr || apply1.stdout);

    const { rows: fb } = await pool.query(
      `SELECT password_hash, staff_credential_class::text FROM users
       WHERE id = '74f4397c-21e3-43ad-bb9f-74cc7b0faa6d'`,
    );
    assert.equal(fb[0].password_hash, "orch-primary-hash");
    assert.equal(fb[0].staff_credential_class, "MANAGER");

    const { rows: aliases } = await pool.query(
      `SELECT normalized_value FROM user_staff_login_aliases
       WHERE organization_id = $1 AND kind = 'LOGIN'`,
      [orgId],
    );
    assert.ok(aliases.some((a) => a.normalized_value === "waiter-login"));

    const apply2 = runMigrate(env, ["--apply"]);
    assert.equal(apply2.status, 0, apply2.stderr || apply2.stdout);
    const { rows: after } = await pool.query(
      `SELECT password_hash FROM users WHERE id = '74f4397c-21e3-43ad-bb9f-74cc7b0faa6d'`,
    );
    assert.equal(after[0].password_hash, "orch-primary-hash");

    const { rows: beforeDelete } = await pool.query(
      `SELECT COUNT(*)::int AS n FROM user_staff_login_aliases WHERE organization_id = $1`,
      [orgId],
    );
    await pool.query(
      `DELETE FROM user_staff_login_aliases
       WHERE organization_id = $1 AND normalized_value = 'waiter-login'`,
      [orgId],
    );
    const { rows: afterDelete } = await pool.query(
      `SELECT COUNT(*)::int AS n FROM user_staff_login_aliases WHERE organization_id = $1`,
      [orgId],
    );
    assert.equal(afterDelete[0].n, beforeDelete[0].n - 1);

    const apply3 = runMigrate(env, ["--apply"]);
    assert.equal(apply3.status, 0, apply3.stderr || apply3.stdout);
    assert.match(
      apply3.stdout,
      /"skippedAlreadyImported"\s*:\s*[1-9]/,
      "later apply must skip already-imported staff rows",
    );
    const { rows: afterReapply } = await pool.query(
      `SELECT COUNT(*)::int AS n FROM user_staff_login_aliases WHERE organization_id = $1`,
      [orgId],
    );
    assert.equal(
      afterReapply[0].n,
      afterDelete[0].n,
      "deleted alias must not be recreated on later deploy",
    );
  });
});