import fs from "node:fs";
import path from "node:path";

const SECRET_FNS = new Set(["getSecret", "cachedSecret"]);
const CONTROL = new Set(["if", "for", "while", "switch", "catch", "with", "await"]);

export function maskSource(src) {
  let out = "";
  let i = 0;
  const n = src.length;
  while (i < n) {
    const c = src[i];
    const d = src[i + 1];
    if (c === "/" && d === "/") {
      while (i < n && src[i] !== "\n") { out += " "; i++; }
      continue;
    }
    if (c === "/" && d === "*") {
      out += "  "; i += 2;
      while (i < n && !(src[i] === "*" && src[i + 1] === "/")) {
        out += src[i] === "\n" ? "\n" : " ";
        i++;
      }
      if (i < n) { out += "  "; i += 2; }
      continue;
    }
    if (c === "'" || c === '"') {
      const q = c;
      out += " "; i++;
      while (i < n && src[i] !== q) {
        if (src[i] === "\\") { out += "  "; i += 2; continue; }
        out += src[i] === "\n" ? "\n" : " ";
        i++;
      }
      if (i < n) { out += " "; i++; }
      continue;
    }
    if (c === "`") {
      out += " "; i++;
      while (i < n && src[i] !== "`") {
        if (src[i] === "\\") { out += "  "; i += 2; continue; }
        if (src[i] === "$" && src[i + 1] === "{") {
          out += "  ";
          i += 2;
          continue;
        }
        out += src[i] === "\n" ? "\n" : " ";
        i++;
      }
      if (i < n) { out += " "; i++; }
      continue;
    }
    out += c;
    i++;
  }
  return out;
}

function isIdentChar(c) { return /[A-Za-z0-9_$]/.test(c || ""); }
function isIdentStart(c) { return /[A-Za-z_$]/.test(c || ""); }

function skipSpaceBack(src, k) {
  while (k >= 0 && /\s/.test(src[k])) k--;
  return k;
}

function readIdentBack(src, k) {
  if (!isIdentChar(src[k])) return null;
  const end = k;
  while (k >= 0 && isIdentChar(src[k])) k--;
  const name = src.slice(k + 1, end + 1);
  if (!isIdentStart(name[0])) return null;
  return { name, start: k + 1 };
}

/** Index of the `(` that opens the parameter list before this `{`, or -1. */
function paramOpenBeforeBrace(src, bracePos) {
  let k = skipSpaceBack(src, bracePos - 1);
  if (k >= 1 && src[k] === ">" && src[k - 1] === "=") return -2; // arrow, caller handles
  let depthParen = 0, depthBrace = 0, depthBracket = 0, depthAngle = 0;
  while (k >= 0) {
    const ch = src[k];
    if (ch === ">") {
      if (k >= 1 && src[k - 1] === "=") return -1;
      depthAngle++;
      k--;
      continue;
    }
    if (ch === "<") {
      if (depthAngle === 0) return -1;
      depthAngle--;
      k--;
      continue;
    }
    if (ch === "]") { depthBracket++; k--; continue; }
    if (ch === "[") {
      if (depthBracket === 0) return -1;
      depthBracket--;
      k--;
      continue;
    }
    if (ch === "}") { depthBrace++; k--; continue; }
    if (ch === "{") {
      if (depthBrace === 0) return -1;
      depthBrace--;
      k--;
      continue;
    }
    if (ch === ")") { depthParen++; k--; continue; }
    if (ch === "(") {
      if (depthParen === 0) return -1;
      depthParen--;
      if (depthParen === 0 && depthBrace === 0 && depthBracket === 0 && depthAngle === 0) return k;
      k--;
      continue;
    }
    if ((ch === ";" || ch === "=") && depthParen === 0 && depthBrace === 0 && depthBracket === 0 && depthAngle === 0) {
      return -1;
    }
    if (depthParen === 0 && depthBrace === 0 && depthBracket === 0 && depthAngle === 0 && /[A-Za-z0-9_$]/.test(ch)) {
      const ident = readIdentBack(src, k);
      if (ident && (ident.name === "class" || ident.name === "interface" || ident.name === "enum" || ident.name === "namespace")) {
        return -1;
      }
    }
    k--;
  }
  return -1;
}

function nameBeforeParen(src, parenPos) {
  let k = skipSpaceBack(src, parenPos - 1);
  if (k >= 0 && src[k] === ">") {
    let depth = 0;
    while (k >= 0) {
      if (src[k] === ">") depth++;
      else if (src[k] === "<") {
        depth--;
        if (depth === 0) { k--; break; }
      }
      k--;
    }
    k = skipSpaceBack(src, k);
  }
  return readIdentBack(src, k);
}

function isFunctionBrace(src, bracePos) {
  const k = skipSpaceBack(src, bracePos - 1);
  if (k >= 1 && src[k] === ">" && src[k - 1] === "=") return true;
  const open = paramOpenBeforeBrace(src, bracePos);
  if (open < 0) return false;
  const ident = nameBeforeParen(src, open);
  if (!ident) return true; // anonymous () { or => already handled
  if (CONTROL.has(ident.name)) return false;
  return true;
}

export function topLevelSecretCalls(text) {
  const src = maskSource(text);
  const hits = [];
  let i = 0;
  let brace = 0;
  let paren = 0;
  let bracket = 0;
  const fnBraces = [];
  const exprArrows = [];
  function inFn() { return fnBraces.length > 0 || exprArrows.length > 0; }
  while (i < src.length) {
    const c = src[i];
    if (c === "{") {
      brace++;
      if (isFunctionBrace(src, i)) fnBraces.push(brace);
      i++;
      continue;
    }
    if (c === "}") {
      brace--;
      while (fnBraces.length && fnBraces[fnBraces.length - 1] > brace) fnBraces.pop();
      while (exprArrows.length && exprArrows[exprArrows.length - 1].brace > brace) exprArrows.pop();
      i++;
      continue;
    }
    if (c === "(") { paren++; i++; continue; }
    if (c === ")") {
      paren--;
      while (exprArrows.length && exprArrows[exprArrows.length - 1].paren > paren) exprArrows.pop();
      i++;
      continue;
    }
    if (c === "[") { bracket++; i++; continue; }
    if (c === "]") {
      bracket--;
      while (exprArrows.length && exprArrows[exprArrows.length - 1].bracket > bracket) exprArrows.pop();
      i++;
      continue;
    }
    if (c === ";" || c === ",") {
      while (exprArrows.length) {
        const a = exprArrows[exprArrows.length - 1];
        if (a.paren === paren && a.brace === brace && a.bracket === bracket) exprArrows.pop();
        else break;
      }
      i++;
      continue;
    }
    if (c === "=" && src[i + 1] === ">") {
      let j = i + 2;
      while (j < src.length && /\s/.test(src[j])) j++;
      if (src[j] !== "{") exprArrows.push({ paren, brace, bracket });
      i += 2;
      continue;
    }
    if (isIdentStart(c)) {
      const start = i;
      i++;
      while (i < src.length && isIdentChar(src[i])) i++;
      const name = src.slice(start, i);
      if (SECRET_FNS.has(name)) {
        let j = i;
        while (j < src.length && /\s/.test(src[j])) j++;
        let p = start - 1;
        while (p >= 0 && /\s/.test(src[p])) p--;
        const prev = readIdentBack(src, p);
        const definition = prev && prev.name === "function";
        if (src[j] === "(" && !definition && !inFn()) {
          const line = src.slice(0, start).split("\n").length;
          hits.push({ line, name, snippet: text.split("\n")[line - 1].trim().slice(0, 160) });
        }
      }
      continue;
    }
    i++;
  }
  return hits;
}


const SKIP_DIR = new Set(["node_modules","dist","generated",".next","coverage","graphify-out","docker-data",".git"]);
const CODE_EXT = new Set([".ts",".tsx",".js",".mjs",".cjs"]);

function isSkipped(rel) {
  const norm = rel.replace(/\\/g, "/");
  if (norm.split("/").some((part) => SKIP_DIR.has(part))) return true;
  if (norm.includes("/__tests__/") || norm.includes("/test/")) return true;
  return /\.(test|spec)\.[cm]?[jt]sx?$/.test(norm);
}

/**
 * @param {string} root
 * @returns {{ file: string, line: number, name: string }[]}
 */
export function scanRepoTopLevelSecretCalls(root) {
  /** @type {{ file: string, line: number, name: string }[]} */
  const hits = [];
  const walk = (dir) => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      if (SKIP_DIR.has(ent.name)) continue;
      const abs = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        walk(abs);
        continue;
      }
      if (!CODE_EXT.has(path.extname(ent.name))) continue;
      const rel = path.relative(root, abs).replace(/\\/g, "/");
      if (isSkipped(rel)) continue;
      const text = fs.readFileSync(abs, "utf8");
      if (!text.includes("getSecret") && !text.includes("cachedSecret")) continue;
      for (const hit of topLevelSecretCalls(text)) {
        hits.push({ file: rel, line: hit.line, name: hit.name });
      }
    }
  };
  walk(root);
  return hits;
}
