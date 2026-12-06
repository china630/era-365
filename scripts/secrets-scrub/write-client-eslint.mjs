#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const content = `{
  "extends": "next/core-web-vitals",
  "rules": {
    "no-restricted-imports": [
      "error",
      {
        "paths": [
          {
            "name": "@era/contracts/server",
            "message": "Server-only lab demo credentials. Never import in Next client/app code; use Node seeds/scripts only."
          },
          {
            "name": "@era/contracts/lab-demo-server",
            "message": "Server-only lab demo credentials. Never import in Next client/app code; use Node seeds/scripts only."
          },
          {
            "name": "@era/satellite-kit/auth/platform-super-admin-bootstrap",
            "message": "Server-only bootstrap password helper. Do not import in client bundles."
          },
          {
            "name": "@era/satellite-kit/auth/local-credentials-file",
            "message": "Server-only credentials file helper. Do not import in client bundles."
          },
          {
            "name": "@era/satellite-kit/auth/staff-pin",
            "message": "Staff PIN hashing is server-only. Do not import in client bundles."
          }
        ]
      }
    ]
  }
}
`;

const targets = [
  "era-orchestrator/apps/web/.eslintrc.json",
  "era-orchestrator/apps/platform-web/.eslintrc.json",
  "era-finance-core/apps/web/.eslintrc.json",
  "era-hotel-pms/.eslintrc.json",
  "era-clinic/.eslintrc.json",
  "era-fnb-pos/.eslintrc.json",
  "era-retail-pos/.eslintrc.json",
  "era-construction/.eslintrc.json",
  "era-crm/.eslintrc.json",
  "era-logistics/.eslintrc.json",
  "era-wholesale/.eslintrc.json",
  "era-auto-service/.eslintrc.json",
  "era-bank/.eslintrc.json",
];

for (const rel of targets) {
  const abs = path.join(ROOT, rel);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, content, "utf8");
  console.log("wrote", rel);
}
