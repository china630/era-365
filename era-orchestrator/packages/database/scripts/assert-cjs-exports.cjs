"use strict";

const db = require("../index.cjs");
const need = [
  "seedSiteContentV4",
  "seedSitePseoPages",
  "seedSiteCatalog",
  "seedSiteArchitectureEdges",
  "seedSiteIndustryPresets",
  "ensureAutoArchitectureEdges",
  "seedLandingModuleMarketing",
  "SITE_SYSTEM_CONFIG_DEFAULTS",
  "PrismaClient",
];

for (const key of need) {
  if (db[key] == null) {
    console.error(`index.cjs missing ${key}`);
    process.exit(1);
  }
}
