/**
 * Prisma-accurate user table identifiers for export/remap CLIs.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { analyzeSchema, quoteCol } from "./migrate-sql-lib.mjs";
import { SATELLITES } from "./migrate-config.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

/** @param {import('./migrate-config.mjs').SATELLITES[number]} cfg */
export function loadUserIdSchema(cfg) {
  const schemaText = fs.readFileSync(path.join(root, cfg.schema), "utf8");
  const { userTable, cpCol } = analyzeSchema(schemaText, cfg.userModels);
  return {
    userTable,
    cpCol: quoteCol(cpCol),
    pkCol: quoteCol("id"),
  };
}

/** Slug aliases (CLI) → migrate-config slug. */
const SLUG_ALIASES = {
  industry_hotel_pms: "industry_hotel",
  industry_hotel: "industry_hotel",
  industry_fnb: "industry_fnb_pos",
  industry_retail_pos: "industry_retail",
};

const ENV_DATABASE_URL_KEYS = {
  industry_hotel: ["HOTEL_PMS_DATABASE_URL", "INDUSTRY_HOTEL_DATABASE_URL", "HOTEL_DATABASE_URL"],
  industry_fnb_pos: ["FNB_POS_DATABASE_URL", "INDUSTRY_FNB_POS_DATABASE_URL"],
  industry_crm: ["CRM_DATABASE_URL", "INDUSTRY_CRM_DATABASE_URL"],
  industry_retail: ["RETAIL_DATABASE_URL", "INDUSTRY_RETAIL_DATABASE_URL"],
  industry_clinic: ["CLINIC_DATABASE_URL", "INDUSTRY_CLINIC_DATABASE_URL"],
};

/** Resolve satellite from --satellite value or orchestrator satellite key. */
export function resolveSatelliteCfg(slugOrKey) {
  const normalized = SLUG_ALIASES[slugOrKey] ?? slugOrKey;
  return (
    SATELLITES.find((s) => s.slug === normalized) ??
    SATELLITES.find((s) => s.orchestratorSatelliteKey === slugOrKey) ??
    null
  );
}

/** Optional DATABASE_URL from ERA_* env when --database-url omitted. */
export function databaseUrlFromEnv(cfg) {
  if (!cfg) return undefined;
  const keys =
    ENV_DATABASE_URL_KEYS[cfg.slug] ??
    [`${cfg.slug.replace(/^industry_/, "").toUpperCase()}_DATABASE_URL`];
  for (const key of keys) {
    const val = process.env[key];
    if (val) return val;
  }
  return undefined;
}