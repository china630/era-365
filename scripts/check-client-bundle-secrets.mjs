#!/usr/bin/env node
/**
 * Scan Next.js client/server emitted bundles for known secret fingerprints.
 * Never prints secret values.
 *
 * Usage: node scripts/check-client-bundle-secrets.mjs <dir> [<dir>...]
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const FP_PATH = path.join(ROOT, "scripts/secrets-scrub/known-fingerprints.json");
const KNOWN_PATH = path.join(ROOT, "tmp/secrets-scrub/known-values.json");

const SHORT_LEN = 8;
const EXT_RE = /\.(js|mjs|cjs|html|json)$/i;

function sha256Salted(salt, value) {
  return crypto
    .createHash("sha256")
    .update(`${salt}:${value}`, "utf8")
    .digest("hex");
}

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(p, out);
    else if (EXT_RE.test(ent.name)) out.push(p);
  }
  return out;
}

function extractQuoted(content) {
  const out = [];
  const re = /(["'])((?:\\.|(?!\1).)*)\1/g;
  let m;
  while ((m = re.exec(content)) !== null) {
    out.push({
      value: m[2].replace(/\\(.)/g, "$1"),
      index: m.index,
      end: m.index + m[0].length,
    });
  }
  // escaped quotes in minified: \"...\"
  const ere = /\\"((?:\\\\.|[^"\\])*)\\"/g;
  while ((m = ere.exec(content)) !== null) {
    out.push({
      value: m[1].replace(/\\(.)/g, "$1"),
      index: m.index,
      end: m.index + m[0].length,
    });
  }
  return out;
}

function lineCol(content, index) {
  let line = 1;
  let col = 1;
  for (let i = 0; i < index && i < content.length; i++) {
    if (content[i] === "\n") {
      line++;
      col = 1;
    } else col++;
  }
  return { line, col };
}

const SECRET_KEY_TOKEN =
  /(?:^|_)(?:pass(?:word|wd)?|pwd|pin|secret|token|api[_-]?key)(?:_|$)/i;

function scanGeneric(file, content, hits) {
  const re =
    /([A-Za-z0-9_]+)\s*[:=]\s*["']([^"']{4,})["']/gi;
  let m;
  while ((m = re.exec(content)) !== null) {
    const key = m[1];
    if (!SECRET_KEY_TOKEN.test(key)) continue;
    // skip obvious non-secret constant names
    if (/_PREFIX$|_TYPE$|_KIND$|_STATUS$|_ROLE$/i.test(key)) continue;
    // namespaced permission / i18n ids such as "admin:staff_pin" are identifiers, not secrets
    if (/^[a-z0-9_-]+(?::[a-z0-9_.*-]+)+$/.test(m[2])) continue;
    const { line, col } = lineCol(content, m.index);
    hits.push({
      file,
      line,
      col,
      key,
      mode: "generic",
    });
  }
}

function leftContextOk(content, index) {
  const left = content.slice(Math.max(0, index - 80), index);
  return /\b(pin|pass|pwd|code|secret|token|password)\b/i.test(left);
}

/**
 * @param {string[]} dirs
 * @param {{ fingerprintsPath?: string, knownPath?: string, root?: string, log?: (s: string) => void }} [opts]
 * @returns {number} exit code (0 clean, 1 hits, 2 usage/config)
 */
export function runScan(dirs, opts = {}) {
  const root = opts.root || ROOT;
  const fpPath = opts.fingerprintsPath || FP_PATH;
  const knownPath = opts.knownPath || KNOWN_PATH;
  const log = opts.log || ((s) => console.log(s));

  if (!dirs || dirs.length === 0) {
    console.error("usage: check-client-bundle-secrets.mjs <dir>...");
    return 2;
  }
  if (!fs.existsSync(fpPath)) {
    console.error("missing known-fingerprints.json");
    return 2;
  }
  const fp = JSON.parse(fs.readFileSync(fpPath, "utf8"));
  const byHash = new Map((fp.entries || []).map((e) => [e.sha256, e]));
  let known = null;
  if (fs.existsSync(knownPath)) {
    known = JSON.parse(fs.readFileSync(knownPath, "utf8"));
  }

  const hits = [];
  for (const d of dirs) {
    const abs = path.isAbsolute(d) ? d : path.join(root, d);
    for (const file of walk(abs)) {
      let content;
      try {
        content = fs.readFileSync(file, "utf8");
      } catch {
        continue;
      }
      const quoted = extractQuoted(content);
      for (const q of quoted) {
        if (q.value.length < 4 || q.value.length > 128) continue;
        const entry = byHash.get(sha256Salted(fp.salt, q.value));
        if (entry) {
          if (entry.len < SHORT_LEN) {
            if (q.value.length !== entry.len) continue;
            if (!leftContextOk(content, q.index)) continue;
          }
          const { line, col } = lineCol(content, q.index);
          hits.push({
            file: path.relative(root, file),
            line,
            col,
            id: entry.id,
            mode: "fingerprint",
          });
        }
        if (known) {
          for (const [id, e] of Object.entries(known.values || {})) {
            if (e.value !== q.value) continue;
            if ((e.len ?? e.value.length) < SHORT_LEN) {
              if (!leftContextOk(content, q.index)) continue;
            }
            const { line, col } = lineCol(content, q.index);
            hits.push({
              file: path.relative(root, file),
              line,
              col,
              id,
              mode: "exact",
            });
          }
        }
      }
      scanGeneric(path.relative(root, file), content, hits);
    }
  }

  const seen = new Set();
  let n = 0;
  for (const h of hits) {
    const k = `${h.file}:${h.line}:${h.col}:${h.id || h.key}`;
    if (seen.has(k)) continue;
    seen.add(k);
    n++;
    if (h.mode === "generic") {
      log(`${h.file}:${h.line}:${h.col}  key=${h.key}`);
    } else {
      log(`${h.file}:${h.line}:${h.col}  id=${h.id}`);
    }
  }
  log(`hits=${n}`);
  return n > 0 ? 1 : 0;
}

function main() {
  const code = runScan(process.argv.slice(2));
  process.exit(code);
}

const isMain =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) main();
