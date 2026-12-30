import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const orgA = process.env.E2E_ORG_A ?? "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const orgNoA = process.env.E2E_ORG_NO_A ?? "104321";
const hostname = process.env.E2E_SHARED_HOST ?? "dbo-e2e-shared.local";
const topology = process.env.E2E_MODE === "DEDICATED" ? "DEDICATED" : "SHARED";
const dataDir = join(process.cwd(), ".data");
mkdirSync(dataDir, { recursive: true });
writeFileSync(join(dataDir, "org-public-numbers.json"), JSON.stringify({ [orgNoA]: orgA }));
writeFileSync(
  join(dataDir, "login-hostnames.json"),
  JSON.stringify({
    [hostname]: {
      organizationId: orgA,
      satelliteKey: "banking_dbo",
      kind: "CUSTOM",
      status: "ACTIVE",
    },
  }),
);
writeFileSync(join(dataDir, "runtime-config.json"), JSON.stringify({ deploymentTopology: topology }));
console.log(`bootstrap: topology=${topology} orgNo ${orgNoA} -> ${orgA}, host ${hostname}`);