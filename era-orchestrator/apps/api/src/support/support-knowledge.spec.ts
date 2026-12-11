import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadKnowledgeFiles, retrieveSnippets } from "./support-knowledge";

describe("support knowledge index", () => {
  const root = mkdtempSync(join(tmpdir(), "era-support-docs-"));

  afterAll(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it("indexes docs and skips env files, secret paths, and card numbers", () => {
    mkdirSync(join(root, "docs", "secrets"), { recursive: true });
    writeFileSync(join(root, "docs", "folio.md"), "Folio charge stays on the guest bill.");
    writeFileSync(join(root, "docs", ".env"), "SECRET_TOKEN=do-not-index");
    writeFileSync(join(root, "docs", "secrets", "note.md"), "API_KEY=hidden-value");
    writeFileSync(join(root, "docs", "card.md"), "A guest paid 4242424242424242 at the desk.");
    const snippets = loadKnowledgeFiles({ docsDir: join(root, "docs"), messagesDirs: [] });
    const blob = snippets.map((snippet) => `${snippet.path}\n${snippet.text}`).join("\n");
    expect(blob).toContain("Folio charge");
    expect(blob).not.toContain("do-not-index");
    expect(blob).not.toContain("hidden-value");
    expect(blob).not.toContain("4242424242424242");
    expect(blob).toContain("[REDACTED_CARD]");
    expect(retrieveSnippets(snippets, "folio charge guest").join("\n")).toContain("folio.md");
  });
});
