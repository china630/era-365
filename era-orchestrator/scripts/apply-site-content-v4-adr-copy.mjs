/**
 * Overlay ADR-backed marketing copy onto site-content-v4.json.
 * Run from era-orchestrator: node scripts/apply-site-content-v4-adr-copy.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const JSON_PATH = path.join(ROOT, "packages/database/prisma/data/site-content-v4.json");
const OVERLAY_PATH = path.join(
  ROOT,
  "packages/database/prisma/data/site-content-v4-adr-copy.json",
);

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function applyLocaleFields(target, overlay, fields) {
  for (const field of fields) {
    if (overlay[field]) target[field] = overlay[field];
  }
}

function main() {
  const data = readJson(JSON_PATH);
  const overlay = readJson(OVERLAY_PATH);

  for (const [slug, row] of Object.entries(overlay.products ?? {})) {
    const product = data.products[slug];
    if (!product) throw new Error(`Unknown product slug in overlay: ${slug}`);
    applyLocaleFields(product, row, [
      "tagline",
      "summary",
      "descriptions",
      "audience",
      "features",
    ]);
    if (row.contentSources) product.contentSources = row.contentSources;
    product.review = "draft";
  }

  for (const [slug, row] of Object.entries(overlay.industries ?? {})) {
    const industry = data.industries[slug];
    if (!industry) throw new Error(`Unknown industry slug in overlay: ${slug}`);
    applyLocaleFields(industry, row, [
      "descriptions",
      "summary",
      "tagline",
      "body",
      "servedNow",
    ]);
    if (row.pains) industry.pains = row.pains;
    if (row.solutions) industry.solutions = row.solutions;
    if (row.contentSources) industry.contentSources = row.contentSources;
    industry.review = "draft";
  }

  data._meta = {
    ...(data._meta ?? {}),
    version: "4.2",
    generated: new Date().toISOString().slice(0, 10),
    adrCopy: "packages/database/prisma/data/site-content-v4-adr-copy.json",
  };

  fs.writeFileSync(JSON_PATH, `${JSON.stringify(data, null, 2)}\n`, "utf8");
  console.log(
    `Applied ADR copy: ${Object.keys(overlay.products ?? {}).length} products, ${Object.keys(overlay.industries ?? {}).length} industries`,
  );
}

main();
