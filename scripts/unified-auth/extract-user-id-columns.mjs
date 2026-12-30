#!/usr/bin/env node
/**
 * Scan a satellite Prisma schema for scalar user-id-like columns and User @relation FKs.
 * Usage: node scripts/unified-auth/extract-user-id-columns.mjs era-crm/prisma/schema.prisma
 */
import fs from "node:fs";
import path from "node:path";

const schemaPath = process.argv[2];
if (!schemaPath) {
  console.error("usage: extract-user-id-columns.mjs <path/to/schema.prisma>");
  process.exit(1);
}
const text = fs.readFileSync(schemaPath, "utf8");
const lines = text.split("\n");

const scalarCols = [];
const userFks = [];
let model = "";
let inUser = false;

for (const line of lines) {
  const modelMatch = line.match(/^model\s+(\w+)\s*\{/);
  if (modelMatch) {
    model = modelMatch[1];
    inUser = model === "User" || model === "OpsUser";
    continue;
  }
  if (line.match(/^\}/)) {
    inUser = false;
    model = "";
    continue;
  }
  if (!model || inUser) continue;

  const fk = line.match(/^\s+(\w+)\s+\w+.*@relation\(fields:\s*\[(\w+)\].*references:\s*\[id\]/);
  if (fk && (line.includes("User") || line.includes("OpsUser"))) {
    const field = fk[2];
    const mapMatch = line.match(/@map\("([^"]+)"\)/);
    const tableMap = lines.find((l) => l.includes(`@@map(`) && model);
    userFks.push({
      model,
      field,
      column: mapMatch ? mapMatch[1] : field.replace(/([A-Z])/g, (_, c) => `_${c.toLowerCase()}`).replace(/^_/, ""),
    });
    continue;
  }

  const scalar = line.match(
    /^\s+(\w+)\s+String(\?)?\s*.*@(map\("([^"]+)"\))?/,
  );
  if (!scalar) continue;
  const name = scalar[1];
  const col = scalar[4] ?? name.replace(/([A-Z])/g, (_, c) => `_${c.toLowerCase()}`).replace(/^_/, "");
  if (
    /userId$/i.test(name) ||
    /UserId$/i.test(name) ||
    name === "ownerId" ||
    name === "assigneeId" ||
    name === "authorId" ||
    /^(created|updated|deleted|invited|decided|actor|author|owner|assignee|uploaded|rated|requested|approver|inviter|invitee|mentioned|published|reviewer|actor)By/i.test(
      name,
    ) ||
    /_(user_id|by_user_id|actor_user_id)$/i.test(col)
  ) {
    if (!line.includes("@relation")) {
      scalarCols.push({ model, field: name, column: col, optional: Boolean(scalar[2]) });
    }
  }
}

const tableName = (model) => {
  const re = new RegExp(`model ${model}[\\s\\S]*?@@map\\("([^"]+)"\\)`);
  const m = text.match(re);
  if (m) return m[1];
  return model.replace(/([A-Z])/g, (_, c) => `_${c.toLowerCase()}`).replace(/^_/, "") + "s";
};

console.log(JSON.stringify({ scalarCols, userFks: userFks.map((f) => ({ ...f, table: tableName(f.model) })) }, null, 2));