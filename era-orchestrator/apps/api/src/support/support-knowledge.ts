import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { Injectable } from "@nestjs/common";
import { redactForModel } from "./support-redact";
import { significantTokens } from "./support-classify";

export type KnowledgeSnippet = {
  path: string;
  text: string;
};

const SKIP_SEGMENT = /(\.env|secrets|credentials|node_modules|generated)/i;
const MAX_FILES = 60;
const MAX_SNIPPET = 900;

function skipped(path: string): boolean {
  const parts = path.split(/[/\\]/);
  return parts.some((part) => SKIP_SEGMENT.test(part) || part.startsWith("."));
}

function walk(dir: string, accept: (name: string) => boolean, acc: string[], depth: number): void {
  if (depth > 5 || acc.length >= MAX_FILES || skipped(dir)) return;
  let entries: string[];
  try {
    entries = readdirSync(dir);
  } catch {
    return;
  }
  for (const name of entries) {
    if (acc.length >= MAX_FILES) return;
    const full = join(dir, name);
    if (skipped(full)) continue;
    let st;
    try {
      st = statSync(full);
    } catch {
      continue;
    }
    if (st.isDirectory()) {
      walk(full, accept, acc, depth + 1);
      continue;
    }
    if (accept(name)) acc.push(full);
  }
}

export function loadKnowledgeFiles(roots: { docsDir: string | null; messagesDirs: string[] }): KnowledgeSnippet[] {
  const files: string[] = [];
  if (roots.docsDir) walk(roots.docsDir, (name) => name.endsWith(".md"), files, 0);
  for (const dir of roots.messagesDirs) {
    walk(dir, (name) => name.endsWith(".json"), files, 0);
  }
  const snippets: KnowledgeSnippet[] = [];
  for (const file of files) {
    let raw = "";
    try {
      raw = readFileSync(file, "utf8");
    } catch {
      continue;
    }
    const text = redactForModel(raw).slice(0, MAX_SNIPPET).trim();
    if (!text) continue;
    snippets.push({ path: relative(process.cwd(), file).split(sep).join("/"), text });
  }
  return snippets;
}

export function retrieveSnippets(snippets: KnowledgeSnippet[], query: string, limit = 4): string[] {
  const tokens = new Set(significantTokens(query));
  if (tokens.size === 0 || snippets.length === 0) return [];
  const ranked = snippets
    .map((snippet) => {
      const hay = snippet.text.toLowerCase();
      let score = 0;
      for (const token of tokens) {
        if (hay.includes(token)) score += 1;
      }
      return { snippet, score };
    })
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
  return ranked.map((row) => `${row.snippet.path}\n${row.snippet.text}`);
}

function findRepoRoot(start: string): string | null {
  let dir = start;
  for (let i = 0; i < 8; i += 1) {
    try {
      if (statSync(join(dir, "docs", "adr")).isDirectory()) return dir;
    } catch {
      /* keep walking */
    }
    const parent = join(dir, "..");
    if (parent === dir) return null;
    dir = parent;
  }
  return null;
}

@Injectable()
export class SupportKnowledgeIndex {
  private cache: KnowledgeSnippet[] | null = null;

  snippets(): KnowledgeSnippet[] {
    if (this.cache) return this.cache;
    const root = findRepoRoot(process.cwd()) ?? findRepoRoot(__dirname);
    if (!root) {
      this.cache = [];
      return this.cache;
    }
    const messagesDirs: string[] = [];
    try {
      for (const name of readdirSync(root)) {
        const messages = join(root, name, "messages");
        try {
          if (statSync(messages).isDirectory()) messagesDirs.push(messages);
        } catch {
          /* no messages dir */
        }
      }
    } catch {
      /* unreadable root */
    }
    this.cache = loadKnowledgeFiles({ docsDir: join(root, "docs"), messagesDirs });
    return this.cache;
  }

  retrieve(query: string): string[] {
    return retrieveSnippets(this.snippets(), query);
  }
}
