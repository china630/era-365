"use strict";

/**
 * CommonJS entry for Nest (`package.json` `main`).
 * `index.ts` is types-only. The API image must load every value the
 * orchestrator runtime imports from `@era365/database` from this file.
 * Do not replace this module with a shorter stub (see era-orchestrator/Dockerfile).
 */
const prisma = require("./generated/client/index.js");
const pricingModuleSeed = require("./runtime-cjs/core/pricing-module-seed.js");
const pricingBundleSeed = require("./runtime-cjs/core/pricing-bundle-seed.js");
const landingModulesSeed = require("./runtime-cjs/core/landing-modules-seed.js");
const siteCatalogSeed = require("./runtime-cjs/core/site-catalog-seed.js");
const siteArchitectureEdgesSeed = require("./runtime-cjs/core/site-architecture-edges-seed.js");
const siteIndustryPresetsSeed = require("./runtime-cjs/core/site-industry-presets-seed.js");
const siteContentV4Seed = require("./runtime-cjs/core/site-content-v4-seed.js");
const sitePseoSeed = require("./runtime-cjs/core/site-pseo-seed.js");
const pricingModuleKeys = require("./runtime-cjs/core/pricing-module-keys.js");
const hotelModuleKeys = require("./runtime-cjs/core/hotel-module-keys.js");
const pricingCatalogCanon = require("./runtime-cjs/core/pricing-catalog-canon.js");

module.exports = {
  ...prisma,
  ...pricingModuleSeed,
  ...pricingBundleSeed,
  ...landingModulesSeed,
  ...siteCatalogSeed,
  ...siteArchitectureEdgesSeed,
  ...siteIndustryPresetsSeed,
  ...siteContentV4Seed,
  ...sitePseoSeed,
  ...pricingModuleKeys,
  ...hotelModuleKeys,
  ...pricingCatalogCanon,
};
