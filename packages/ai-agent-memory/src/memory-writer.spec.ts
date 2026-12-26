import { createHashEmbeddingProvider } from "./embedding/hash-embed";
import { MemoryWriter } from "./memory-writer";
import { InMemoryVectorMemoryStore } from "./store/in-memory-store";
import type { GuardContext } from "./types";

const orgA = "11111111-1111-4111-8111-111111111111";

function ctx(): GuardContext {
  return {
    surface: "SUPPORT",
    organizationId: orgA,
    actor: { kind: "STAFF" },
    channel: "IN_APP",
    locale: "en",
    conversationId: "c1",
    requestId: "r1",
  };
}

describe("MemoryWriter PII scrub", () => {
  it("scrubs semantic title and sourcePath before persist", async () => {
    const store = new InMemoryVectorMemoryStore({ dimensions: 8 });
    const writer = new MemoryWriter({
      store,
      embeddings: createHashEmbeddingProvider(8),
    });
    await writer.writeSemantic(ctx(), {
      sourcePath: "docs/contact user@example.com.md",
      title: "Reach user@example.com for help",
      content: "Generic FAQ content",
      contentHash: "h-semantic-title",
      version: 1,
    });
    const hits = await store.searchSemantic(
      { organizationId: orgA, surface: "SUPPORT" },
      { limit: 5, queryText: "FAQ" },
    );
    const blob = hits.map((h) => h.text).join(" ");
    expect(blob).not.toContain("user@example.com");
    expect(blob).not.toMatch(/@[\w.-]+\.\w+/);
  });

  it("scrubs episodic outcome text", async () => {
    const store = new InMemoryVectorMemoryStore({ dimensions: 8 });
    const writer = new MemoryWriter({
      store,
      embeddings: createHashEmbeddingProvider(8),
    });
    await writer.writeEpisode(ctx(), {
      sourceType: "SUPPORT_ITEM",
      sourceId: "outcome-scrub",
      problem: "Billing question",
      actions: "Explained policy",
      outcome: "RESOLVED email leaked user@example.com",
    });
    const hits = await store.searchEpisodic(
      { organizationId: orgA, surface: "SUPPORT" },
      { limit: 3, queryText: "Billing" },
    );
    expect(hits[0]?.text).not.toContain("user@example.com");
  });
});