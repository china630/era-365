#!/usr/bin/env node
/**
 * Lint docs/agent-cards against manifests, ports, and package scripts.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REQUIRED = [
  "Identity",
  "Owns",
  "Never touch",
  "Entry points",
  "Contracts",
  "Commands",
  "Invariants",
  "Pitfalls",
  "Long map",
];

/** Public ports from docs/ECOSYSTEM_URLS.md (industry table + port map). */
export const CARD_PORTS = {
  orchestrator: 4000,
  finance: 4100,
  "data-hub": 4200,
  "bank-core": 4300,
  hotel: 3201,
  fnb: 3202,
  clinic: 3203,
  retail: 3204,
  logistics: 3205,
  construction: 3206,
  crm: 3207,
  "auto-service": 3208,
  wholesale: 3209,
  bank: 3210,
  "bank-dbo": 3211,
  "lab-connector": 9245,
};

const RULE_FILE = {
  orchestrator: "orchestrator.mdc",
  finance: "finance.mdc",
  "data-hub": "data-hub.mdc",
  "bank-core": "bank.mdc",
  hotel: "hotel.mdc",
  fnb: "fnb.mdc",
  clinic: "clinic.mdc",
  retail: "retail.mdc",
  logistics: "logistics.mdc",
  construction: "construction.mdc",
  crm: "crm.mdc",
  "auto-service": "auto-service.mdc",
  wholesale: "wholesale.mdc",
  bank: "bank.mdc",
  "bank-dbo": "bank-dbo.mdc",
};

const SECRET_RE = [
  /\b(password|passwd|api[_-]?key|secret|token)\s*[:=]\s*\S+/i,
  /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i,
  /(?:\+|00)\d[\d\s()-]{8,}\d/,
];

export function parseScope(markdown) {
  const m = markdown.match(/<!--\s*agent-scope([\s\S]*?)-->/);
  if (!m) return null;
  const out = { owns: [], shared_read_only: [], allow_with_note: [] };
  let cur = null;
  for (const line of m[1].split(/\r?\n/)) {
    const h = line.match(/^([a-z_]+):\s*/);
    if (h && h[1] in out) {
      cur = h[1];
      continue;
    }
    const item = line.match(/^\s+-\s+(\S+)/);
    if (item && cur) out[cur].push(item[1]);
  }
  return out;
}

function section(markdown, title) {
  const re = new RegExp(`## ${title}\\n([\\s\\S]*?)(?=\\n## |$)`);
  return re.exec(markdown)?.[1] ?? "";
}

function scriptsOf(pkgPath) {
  if (!fs.existsSync(pkgPath)) return new Set();
  const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
  return new Set(Object.keys(pkg.scripts ?? {}));
}

export function lintAgentCards(root) {
  const errors = [];
  const cardsDir = path.join(root, "docs", "agent-cards");
  const manifests = fs.readFileSync(
    path.join(root, ".cursor", "skills", "era-git-ship", "manifests.yaml"),
    "utf8",
  );
  const satBlock = manifests.split(/^satellites:\s*$/m)[1] ?? "";
  const dirs = [...satBlock.matchAll(/^\s{2}(\S+):\s*$/gm)]
    .map((m) => m[1])
    .filter((k) => k !== "never_commit");
  const dirByKey = {};
  for (const key of dirs) {
    const slice = satBlock.split(new RegExp(`^  ${key}:\\s*$`, "m"))[1] ?? "";
    const d = /dir:\s*(\S+)/.exec(slice)?.[1];
    if (d) dirByKey[key] = d;
  }
  const requiredIds = [
    ...dirs.map((k) => (k === "fnb-pos" ? "fnb" : k === "retail-pos" ? "retail" : k)),
    "orchestrator",
    "finance",
    "data-hub",
    "bank-core",
    "lab-connector",
    "shared-packages",
  ];
  const rootScripts = scriptsOf(path.join(root, "package.json"));

  for (const id of requiredIds) {
    const file = path.join(cardsDir, `${id}.md`);
    if (!fs.existsSync(file)) {
      errors.push(`missing card docs/agent-cards/${id}.md`);
      continue;
    }
    const text = fs.readFileSync(file, "utf8");
    const lineCount = text.split(/\r?\n/).filter((_, i, arr) => i < arr.length - 1 || arr[i] !== "").length;
    const lines = text.endsWith("\n") ? text.split(/\r?\n/).length - 1 : text.split(/\r?\n/).length;
    if (lines > 70) errors.push(`${id}.md has ${lines} lines (max 70)`);
    for (const title of REQUIRED) {
      if (!text.includes(`## ${title}`)) errors.push(`${id}.md missing ## ${title}`);
    }
    const scope = parseScope(text);
    if (!scope || scope.owns.length < 1) errors.push(`${id}.md missing agent-scope owns`);
    if (scope) {
      for (const group of ["owns", "shared_read_only", "allow_with_note"]) {
        for (const pat of scope[group]) {
          if (pat.includes("**") || pat.includes("*")) continue;
          if (!fs.existsSync(path.join(root, pat))) errors.push(`${id}.md path missing: ${pat}`);
        }
      }
    }
    for (const re of SECRET_RE) {
      if (re.test(text)) errors.push(`${id}.md matches secret-like pattern ${re}`);
    }
    const port = CARD_PORTS[id];
    if (port && !text.includes(`**${port}**`)) errors.push(`${id}.md missing port ${port}`);
    const ruleName = RULE_FILE[id];
    if (ruleName && port) {
      const rulePath = path.join(root, ".cursor", "rules", "satellites", ruleName);
      const rule = fs.existsSync(rulePath) ? fs.readFileSync(rulePath, "utf8") : "";
      if (!rule.includes(`**${port}**`)) errors.push(`${ruleName} missing port ${port} required by ${id}.md`);
    }
    const commands = section(text, "Commands");
    const pkgDir = scope?.owns?.[0]?.replace(/\/\*\*$/, "") ?? "";
    const pkgScripts = scriptsOf(path.join(root, pkgDir, "package.json"));
    for (const m of commands.matchAll(/npm run ([a-zA-Z0-9:_-]+)/g)) {
      if (!pkgScripts.has(m[1]) && !rootScripts.has(m[1])) {
        errors.push(`${id}.md npm run ${m[1]} is not in ${pkgDir || "package"} or root package.json`);
      }
    }
    void lineCount;
  }

  for (const [key, dir] of Object.entries(dirByKey)) {
    const id = key === "fnb-pos" ? "fnb" : key === "retail-pos" ? "retail" : key;
    const file = path.join(cardsDir, `${id}.md`);
    if (!fs.existsSync(file)) continue;
    const text = fs.readFileSync(file, "utf8");
    if (!text.includes(`${dir}/**`) && !text.includes(`${dir}/`)) {
      errors.push(`${id}.md does not own ${dir}`);
    }
  }
  return errors;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const errors = lintAgentCards(root);
  if (errors.length) {
    console.error(`FAIL lint-agent-cards: ${errors.length} error(s)`);
    for (const e of errors) console.error(`  ${e}`);
    process.exit(1);
  }
  console.log("PASS lint-agent-cards");
}
