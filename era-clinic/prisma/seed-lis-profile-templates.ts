/**
 * Idempotent upsert of global lis_profile_template rows from
 * prisma/seed-data/lis-profile-templates/catalog.json.
 * Code-map JSON (lis-code-map-templates) is a different catalog: it is applied
 * onto a lis_device, which prod cannot invent without a connector.
 * Run: npx tsx prisma/seed-lis-profile-templates.ts
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { PrismaClient, type LisProfileTemplateStatus } from "@prisma/client";

const prisma = new PrismaClient();

function normalizeStatus(raw: string): LisProfileTemplateStatus {
  const s = raw.toUpperCase();
  if (s === "VERIFIED" || s === "DRAFT" || s === "UNVERIFIED") return s;
  return "UNVERIFIED";
}

async function main() {
  const catalogPath = path.join(
    process.cwd(),
    "prisma",
    "seed-data",
    "lis-profile-templates",
    "catalog.json",
  );
  const rows = JSON.parse(readFileSync(catalogPath, "utf8")) as Array<{
    key: string;
    version: string;
    driver: string;
    status: string;
    vendor: string;
    model: string;
    category: string;
    body: unknown;
    sources: unknown[];
    minConnectorVersion: string;
    signature?: string;
  }>;
  let upserted = 0;
  for (const row of rows) {
    const status = normalizeStatus(row.status);
    await prisma.lisProfileTemplate.upsert({
      where: { key_version: { key: row.key, version: row.version } },
      create: {
        key: row.key,
        version: row.version,
        driver: row.driver || "raw-capture",
        status,
        vendor: row.vendor || "Unknown",
        model: row.model || row.key,
        category: row.category || "CHEMISTRY",
        bodyJson: JSON.stringify(row.body ?? {}),
        sourcesJson: JSON.stringify(row.sources ?? []),
        minConnectorVersion: row.minConnectorVersion || "0.1.0",
        signature: row.signature || "",
      },
      update: {
        driver: row.driver || "raw-capture",
        status,
        vendor: row.vendor || "Unknown",
        model: row.model || row.key,
        category: row.category || "CHEMISTRY",
        bodyJson: JSON.stringify(row.body ?? {}),
        sourcesJson: JSON.stringify(row.sources ?? []),
        minConnectorVersion: row.minConnectorVersion || "0.1.0",
        signature: row.signature || "",
      },
    });
    upserted += 1;
  }
  console.log(JSON.stringify({ upserted }));
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
