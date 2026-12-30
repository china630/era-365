#!/usr/bin/env node
import assert from "node:assert/strict";
import { execSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import { SATELLITES } from "../unified-auth/migrate-config.mjs";
import { analyzeSchema } from "../unified-auth/migrate-sql-lib.mjs";
import { seedMismatchedStaffUser } from "../unified-auth/migrate-test-seed.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const unifiedAuthDir = path.join(root, "scripts/unified-auth");
/** Prisma CLI for migrate diff (era-crm is installed in CI; local snapshot usually has it). */
const prismaCliDir = path.join(root, "era-crm");
const { Client } = createRequire(path.join(root, "packages/satellite-kit/package.json"))("pg");

const adminUrl =
  process.env.UNIFIED_AUTH_MIGRATE_DATABASE_URL ||
  process.env.DATABASE_URL ||
  "postgresql://build:build@127.0.0.1:5432/build";

const runApplyTests =
  process.env.CI === "true" ||
  process.env.CI === "1" ||
  Boolean(process.env.UNIFIED_AUTH_MIGRATE_DATABASE_URL);

describe("unified-auth migrate SQL generator", () => {
  it("regenerates industry scripts with prisma-accurate identifiers", () => {
    const r = spawnSync(process.execPath, [path.join(unifiedAuthDir, "generate-migrate-sql.mjs")], {
      cwd: root,
      encoding: "utf8",
    });
    assert.equal(r.status, 0, r.stderr);
    const crm = fs.readFileSync(path.join(unifiedAuthDir, "migrate-industry_crm-user-ids.sql"), "utf8");
    assert.match(crm, /FROM "User" u/);
    assert.match(crm, /CREATE TEMP TABLE _auth_user_id_map/);
    assert.match(crm, /ON COMMIT DROP/);
    assert.doesNotMatch(crm, /CREATE TABLE IF NOT EXISTS _auth_user_id_map/);
    assert.match(crm, /"ImportBatch"\."createdBy"/);
    const retail = fs.readFileSync(
      path.join(unifiedAuthDir, "migrate-industry_retail-user-ids.sql"),
      "utf8",
    );
    assert.match(retail, /user_logins\."userId"/);
    assert.doesNotMatch(retail, /UPDATE user_logins t SET user_id/);
    const hotel = fs.readFileSync(
      path.join(unifiedAuthDir, "migrate-industry_hotel-user-ids.sql"),
      "utf8",
    );
    assert.match(hotel, /IS DISTINCT FROM u\.control_plane_user_id::text/);
    assert.match(hotel, /clinic_lifecycle_outbox/);
    assert.doesNotMatch(hotel, /createdByTokenHash/i);
    assert.match(hotel, /clinic_lifecycle_outbox.*'\{payload,actorUserId\}'/);
    const fnbSql = fs.readFileSync(
      path.join(unifiedAuthDir, "migrate-industry_fnb_pos-user-ids.sql"),
      "utf8",
    );
    assert.doesNotMatch(fnbSql, /clinic_lifecycle_outbox/);
    assert.match(
      fs.readFileSync(path.join(unifiedAuthDir, "migrate-industry_hotel-user-ids-dryrun.sql"), "utf8"),
      /active_users_without_control_plane_user_id/,
    );
    const orchHotel = fs.readFileSync(
      path.join(unifiedAuthDir, "migrate-orchestrator-workforce-industry_hotel_pms.sql"),
      "utf8",
    );
    assert.match(orchHotel, /satellite_key = 'industry_hotel_pms'/);
  });

  for (const cfg of SATELLITES) {
    it(`${cfg.slug} user table matches Prisma`, () => {
      const text = fs.readFileSync(path.join(root, cfg.schema), "utf8");
      const { userTable } = analyzeSchema(text, cfg.userModels);
      const sql = fs.readFileSync(path.join(unifiedAuthDir, cfg.file), "utf8");
      assert.match(sql, new RegExp(`FROM ${userTable.replace(/"/g, '\\"')} u`));
    });
  }
});

describe(
  "unified-auth migrate SQL apply (postgres)",
  {
    skip: runApplyTests
      ? false
      : "integration runs in CI (postgres service) or with UNIFIED_AUTH_MIGRATE_DATABASE_URL",
  },
  () => {
    it("clinic migrate is no-op when PK already matches control_plane_user_id", async () => {
      const cfg = SATELLITES.find((c) => c.slug === "industry_clinic");
      assert.ok(cfg);
      const schema = "ua_mig_clinic_aligned";
      const pkgDir = path.join(root, cfg.packageDir);
      const migrateSqlPath = path.join(unifiedAuthDir, cfg.file);
      const admin = new Client({ connectionString: adminUrl });
      await admin.connect();
      await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
      await admin.query(`CREATE SCHEMA ${schema}`);
      const base = adminUrl.split("?")[0];
      const dbUrl = `${base}?schema=${schema}`;
      const env = { ...process.env, DATABASE_URL: dbUrl };
      try {
        const schemaPath = path.join(root, cfg.schema);
        const ddl = execSync(
          `npx prisma migrate diff --from-empty --to-schema-datamodel ${schemaPath} --script`,
          { cwd: prismaCliDir, env, encoding: "utf8", timeout: 300_000 },
        );
        const run = new Client({ connectionString: dbUrl });
        await run.connect();
        await run.query(`SET search_path TO ${schema}`);
        await run.query(ddl);
        const orchId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
        const orgId = "org-clinic-already-aligned";
        const roleId = "cmigraterole001";
        await run.query(
          `INSERT INTO "Role" (id, "organizationId", code, name, "permissionsJson")
           VALUES ($1, $2, 'ADMIN', 'Admin', '[]')`,
          [roleId, orgId],
        );
        await run.query(
          `INSERT INTO "User" (id, "organizationId", login, "fullName", "passwordHash", "roleId", control_plane_user_id)
           VALUES ($1::uuid, $2, 'aligned', 'Aligned', 'x', $3, $1::uuid)`,
          [orchId, orgId, roleId],
        );
        const sql = fs.readFileSync(migrateSqlPath, "utf8");
        await run.query(sql);
        await run.query(sql);
        const mismatch = await run.query(
          `SELECT COUNT(*)::int AS n FROM "User" u
           WHERE u.control_plane_user_id IS NOT NULL
             AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text`,
        );
        assert.equal(mismatch.rows[0].n, 0);
        await run.end();
      } finally {
        await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
        await admin.end();
      }
    });

    for (const cfg of SATELLITES) {
      it(
        `applies ${cfg.file} on prisma schema (empty + seeded)`,
        { timeout: 600_000 },
        async () => {
          const schema = `ua_mig_${cfg.slug.replace(/-/g, "_")}`;
          const pkgDir = path.join(root, cfg.packageDir);
          const migrateSqlPath = path.join(unifiedAuthDir, cfg.file);

          const admin = new Client({ connectionString: adminUrl });
          await admin.connect();
          await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
          await admin.query(`CREATE SCHEMA ${schema}`);
          await admin.query(`SET search_path TO ${schema}`);
          const base = adminUrl.split("?")[0];
          const dbUrl = `${base}?schema=${schema}`;
          const env = { ...process.env, DATABASE_URL: dbUrl };

          try {
            const schemaPath = path.join(root, cfg.schema);
            const ddl = execSync(
              `npx prisma migrate diff --from-empty --to-schema-datamodel ${schemaPath} --script`,
              { cwd: prismaCliDir, env, encoding: "utf8", timeout: 300_000 },
            );

            const run = new Client({ connectionString: dbUrl });
            await run.connect();
            await run.query(`SET search_path TO ${schema}`);
            await run.query(ddl);
            const sql = fs.readFileSync(migrateSqlPath, "utf8");
            await run.query(sql);

            const { oldId, newId, table, pkCol } = await seedMismatchedStaffUser(
              cfg.packageDir,
              run,
            );
            await run.query(sql);

            const q = await run.query(
              `SELECT ${pkCol}::text AS pk, control_plane_user_id::text AS cp FROM ${table} WHERE ${pkCol}::text = $1`,
              [newId],
            );
            assert.equal(q.rowCount, 1, "migrated row exists");
            assert.equal(q.rows[0].pk, newId);
            assert.equal(q.rows[0].cp, newId);
            assert.notEqual(oldId, newId);
            await run.end();
          } finally {
            await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
            await admin.end();
          }
        },
      );
    }
  },
);