/**
 * Shared helpers for env-example secret placeholder scan + scrub.
 * Never logs secret values.
 */
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(__dirname, "../..");

export const SECRET_KEY_RE =
  /(SECRET|PASSWORD|PASSPHRASE|TOKEN|API_KEY|PRIVATE_KEY|PIN|SALT|ENCRYPTION_KEY|HASH_KEY)/i;

/** Values that are already safe placeholders (empty handled separately). */
export const PLACEHOLDER_RE =
  /^(CHANGE[_-]ME|<.*>|\$\{|your-|replace|example|xxx|ci-only-)/i;

export const PLACEHOLDERS = {
  hex: "CHANGE_ME_generate_with_openssl_rand_hex_32",
  base64: "CHANGE_ME_generate_with_openssl_rand_base64_32",
  password: "CHANGE_ME_generate_password_16",
};

export const GENERATE_COMMENTS = {
  hex: "# generate: openssl rand -hex 32",
  base64: "# generate: openssl rand -base64 32",
  password: "# generate: openssl rand -base64 12 | tr -d '/+=' | cut -c1-16",
};

/**
 * @param {string | null | undefined} v
 * @returns {boolean}
 */
export function isPlaceholder(v) {
  if (v == null) return true;
  const t = String(v).trim();
  if (!t) return true;
  return PLACEHOLDER_RE.test(t);
}

/**
 * @param {string} raw
 * @returns {string}
 */
export function stripQuotes(raw) {
  let val = String(raw).trim();
  if (
    (val.startsWith('"') && val.endsWith('"')) ||
    (val.startsWith("'") && val.endsWith("'"))
  ) {
    val = val.slice(1, -1);
  }
  return val;
}

/**
 * @param {string} key
 * @param {string} value
 * @returns {"hex" | "base64" | "password"}
 */
export function classifySecret(key, value) {
  if (/PASSWORD|PASSPHRASE/i.test(key)) return "password";
  if (/(^|_)PIN$/i.test(key) && !/TOKEN|SECRET|KEY/i.test(key)) {
    return "password";
  }
  const v = String(value);
  if (/^[0-9a-fA-F]{32,}$/.test(v) && v.length % 2 === 0) return "hex";
  // Classic base64 (require + / or = so tok_* strings are not misclassified)
  if (
    v.length >= 24 &&
    /^[A-Za-z0-9+/]+=*$/.test(v) &&
    /[+/=]/.test(v)
  ) {
    return "base64";
  }
  // tokens and remaining secrets → hex placeholder
  return "hex";
}

/**
 * @param {string} [cwd]
 * @returns {string[]}
 */
export function listEnvExampleFiles(cwd = ROOT) {
  let listed;
  try {
    listed = execSync(
      'git ls-files "*.example" "*env.example" "*env.production.example" "docker/*.env*" ".env*" "era-finance-core/docker/*"',
      { cwd, encoding: "utf8" },
    )
      .split(/\r?\n/)
      .filter(Boolean);
  } catch {
    listed = [];
  }

  return listed.filter((rel) => {
    if (/\.pem\.example$/i.test(rel)) return false;
    return /\.example$|\.env(\.|$)|migrate-to-stack\.env$|stack\.local\.env/i.test(
      rel,
    );
  });
}

/**
 * @typedef {{ file: string, line: number, key: string, kind: "hex"|"base64"|"password", len: number }} EnvExampleHit
 */

/**
 * Scan one env-style file for non-placeholder secret keys.
 * @param {string} absPath
 * @param {string} [relPath]
 * @returns {EnvExampleHit[]}
 */
export function scanEnvExampleContent(content, relPath = "<memory>") {
  /** @type {EnvExampleHit[]} */
  const hits = [];
  const lines = content.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line || line.trimStart().startsWith("#")) continue;
    const m = line.match(/^([A-Za-z0-9_.-]+)\s*=\s*(.*)$/);
    if (!m) continue;
    const key = m[1];
    if (!SECRET_KEY_RE.test(key)) continue;
    const val = stripQuotes(m[2]);
    if (isPlaceholder(val)) continue;
    const kind = classifySecret(key, val);
    hits.push({
      file: relPath,
      line: i + 1,
      key,
      kind,
      len: val.length,
    });
  }
  return hits;
}

/**
 * @param {string} absPath
 * @param {string} relPath
 * @returns {EnvExampleHit[]}
 */
export function scanEnvExampleFile(absPath, relPath) {
  if (!fs.existsSync(absPath)) return [];
  return scanEnvExampleContent(fs.readFileSync(absPath, "utf8"), relPath);
}

/**
 * @param {string} [cwd]
 * @returns {EnvExampleHit[]}
 */
export function scanAllEnvExamples(cwd = ROOT) {
  const hits = [];
  for (const rel of listEnvExampleFiles(cwd)) {
    const abs = path.join(cwd, rel);
    hits.push(...scanEnvExampleFile(abs, rel.replace(/\\/g, "/")));
  }
  return hits;
}

/**
 * @param {string} prevLine
 * @param {string} comment
 */
function hasGenerateComment(prevLine, comment) {
  if (!prevLine) return false;
  const t = prevLine.trim();
  if (!t.startsWith("#")) return false;
  if (t === comment) return true;
  if (/#\s*generate:\s*openssl/i.test(t)) return true;
  return false;
}

/**
 * Scrub non-placeholder secret assignments in env-example content.
 * Never includes secret values in return payload.
 *
 * @param {string} content
 * @returns {{ content: string, replacedKeys: string[], counts: { hex: number, base64: number, password: number } }}
 */
export function scrubEnvExampleContent(content) {
  const lines = content.split(/\r?\n/);
  /** @type {string[]} */
  const replacedKeys = [];
  const counts = { hex: 0, base64: 0, password: 0 };
  /** @type {string[]} */
  const out = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line || line.trimStart().startsWith("#")) {
      out.push(line);
      continue;
    }
    const m = line.match(/^([A-Za-z0-9_.-]+)(\s*=\s*)(.*)$/);
    if (!m) {
      out.push(line);
      continue;
    }
    const key = m[1];
    const eq = m[2];
    const rawRhs = m[3];
    if (!SECRET_KEY_RE.test(key)) {
      out.push(line);
      continue;
    }
    const val = stripQuotes(rawRhs);
    if (isPlaceholder(val)) {
      out.push(line);
      continue;
    }
    const kind = classifySecret(key, val);
    const placeholder = PLACEHOLDERS[kind];
    const comment = GENERATE_COMMENTS[kind];
    const prev = out.length > 0 ? out[out.length - 1] : "";
    if (!hasGenerateComment(prev, comment)) {
      out.push(comment);
    }
    out.push(`${key}${eq}${placeholder}`);
    replacedKeys.push(key);
    counts[kind] += 1;
  }

  return {
    content: out.join("\n"),
    replacedKeys,
    counts,
  };
}

/**
 * @param {string} absPath
 * @returns {{ replacedKeys: string[], counts: { hex: number, base64: number, password: number }, changed: boolean }}
 */
export function scrubEnvExampleFile(absPath) {
  const before = fs.readFileSync(absPath, "utf8");
  const { content, replacedKeys, counts } = scrubEnvExampleContent(before);
  const changed = content !== before;
  if (changed) {
    fs.writeFileSync(absPath, content, "utf8");
  }
  return { replacedKeys, counts, changed };
}
