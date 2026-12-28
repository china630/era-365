#!/usr/bin/env node
/**
 * Bake satellite Prisma schemas and bundle staff credential migration for production (no tsx).
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import esbuild from "esbuild";

const scriptsDir = resolve(dirname(fileURLToPath(import.meta.url)));
const orchRoot = resolve(scriptsDir, "..");
const repoRoot = resolve(orchRoot, "..");
const schemaSources =
  process.env.STAFF_MIGRATE_SCHEMA_ROOT?.trim() ||
  resolve(repoRoot, "staff-migrate-schemas");
const bakedDir = resolve(scriptsDir, "staff-migrate-baked");
const distDir = resolve(scriptsDir, "dist");

const SATELLITE_SCHEMA_FILES = {
  industry_hotel_pms: {
    baked: "industry_hotel_pms.prisma",
    repo: "era-hotel-pms/prisma/schema.prisma",
  },
  industry_clinic: {
    baked: "industry_clinic.prisma",
    repo: "era-clinic/prisma/schema.prisma",
  },
  industry_fnb_pos: {
    baked: "industry_fnb_pos.prisma",
    repo: "era-fnb-pos/prisma/schema.prisma",
  },
  industry_retail: {
    baked: "industry_retail_pos.prisma",
    repo: "era-retail-pos/prisma/schema.prisma",
  },
  industry_logistics: {
    baked: "industry_logistics.prisma",
    repo: "era-logistics/prisma/schema.prisma",
  },
  industry_construction: {
    baked: "industry_construction.prisma",
    repo: "era-construction/prisma/schema.prisma",
  },
  industry_crm: {
    baked: "industry_crm.prisma",
    repo: "era-crm/prisma/schema.prisma",
  },
  industry_auto_service: {
    baked: "industry_auto_service.prisma",
    repo: "era-auto-service/prisma/schema.prisma",
  },
  industry_wholesale: {
    baked: "industry_wholesale.prisma",
    repo: "era-wholesale/prisma/schema.prisma",
  },
};

mkdirSync(bakedDir, { recursive: true });
mkdirSync(distDir, { recursive: true });

const manifest = {};
for (const [key, paths] of Object.entries(SATELLITE_SCHEMA_FILES)) {
  const bakedPath = resolve(schemaSources, paths.baked);
  const repoPath = resolve(repoRoot, paths.repo);
  let abs = bakedPath;
  if (!existsSync(abs)) {
    abs = repoPath;
  }
  if (!existsSync(abs)) {
    throw new Error(
      `Missing Prisma schema for ${key}: tried ${bakedPath} and ${repoPath}`,
    );
  }
  manifest[key] = readFileSync(abs, "utf8");
}
writeFileSync(
  resolve(bakedDir, "schemas.json"),
  `${JSON.stringify(manifest)}\n`,
  "utf8",
);

const entrypoints = [
  "migrate-staff-credentials-from-satellites.ts",
  "migrate-staff-credentials-all.ts",
];

for (const entry of entrypoints) {
  const out = entry.replace(/\.ts$/, ".cjs");
  await esbuild.build({
    entryPoints: [resolve(scriptsDir, entry)],
    outfile: resolve(distDir, out),
    bundle: true,
    platform: "node",
    target: "node22",
    format: "cjs",
    sourcemap: true,
    packages: "external",
    external: ["@era365/database", "pg", "@prisma/adapter-pg", "dotenv"],
    logLevel: "info",
  });
}

console.log("staff-migrate bundle OK:", distDir);