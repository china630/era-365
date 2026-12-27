/**
 * Real Postgres HTTP smoke: migration SQL executes against isolated DB shapes.
 * Requires STAFF_MIGRATE_HTTP_INTEGRATION=1 and DATABASE_URL (build profile).
 */
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import pg from "pg";
import { buildProfileFromSatelliteKey } from "../lib/staff-migrate-satellite-sql.ts";

const enabled = process.env.STAFF_MIGRATE_HTTP_INTEGRATION === "1";
const dbUrl = process.env.DATABASE_URL?.trim();

describe("staff-migrate HTTP/integration (postgres)", { skip: !enabled || !dbUrl }, () => {
  /** @type {import("pg").Pool} */
  let pool;

  before(async () => {
    pool = new pg.Pool({ connectionString: dbUrl });
    await pool.query(`
      CREATE SCHEMA IF NOT EXISTS staff_migrate_it;
      DROP TABLE IF EXISTS staff_migrate_it.fnb_users;
      DROP TABLE IF EXISTS staff_migrate_it.roles;
      CREATE TABLE staff_migrate_it.roles (
        id text PRIMARY KEY,
        organization_id text NOT NULL,
        code text NOT NULL
      );
      CREATE TABLE staff_migrate_it.fnb_users (
        id text PRIMARY KEY,
        organization_id text NOT NULL,
        login text NOT NULL,
        email text,
        phone text,
        password_hash text NOT NULL,
        status text NOT NULL,
        control_plane_user_id uuid,
        cp_employment_id text,
        role_id text REFERENCES staff_migrate_it.roles(id)
      );
      INSERT INTO staff_migrate_it.roles (id, organization_id, code)
        VALUES ('r1', '11111111-1111-4111-8111-111111111111', 'WAITER');
      INSERT INTO staff_migrate_it.fnb_users (id, organization_id, login, password_hash, status, role_id)
        VALUES ('u1', '11111111-1111-4111-8111-111111111111', 'waiter1', 'h1', 'ACTIVE', 'r1');
    `);
  });

  after(async () => {
    await pool?.end();
  });

  it("fnb load SQL joins roles table without error (twice)", async () => {
    const profile = buildProfileFromSatelliteKey("industry_fnb_pos");
    const sql = profile.loadActiveStaffSql.replace(/\busers\b/g, "staff_migrate_it.fnb_users").replace(
      /JOIN roles sat_role/,
      "JOIN staff_migrate_it.roles sat_role",
    );
    for (let i = 0; i < 2; i += 1) {
      const { rows } = await pool.query(sql);
      assert.equal(rows.length, 1);
      assert.equal(rows[0].satelliteRoleCode, "WAITER");
    }
  });
});