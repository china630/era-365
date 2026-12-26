import { createHashEmbeddingProvider } from "../embedding/hash-embed";
import { MemoryWriter } from "../memory-writer";
import { InMemoryVectorMemoryStore } from "./in-memory-store";

const org = "11111111-1111-4111-8111-111111111111";

describe("InMemoryVectorMemoryStore surface isolation", () => {
  it("keeps SUPPORT and CRM episodes separate for same source id", async () => {
    const store = new InMemoryVectorMemoryStore({ dimensions: 8 });
    const writer = new MemoryWriter({
      store,
      embeddings: createHashEmbeddingProvider(8),
    });
    const base = {
      organizationId: org,
      actor: { kind: "STAFF" as const },
      channel: "IN_APP" as const,
      locale: "en" as const,
      conversationId: "c1",
      requestId: "r1",
    };
    await writer.writeEpisode(
      { ...base, surface: "SUPPORT" },
      {
        sourceType: "SUPPORT_ITEM",
        sourceId: "shared-id",
        problem: "Support surface case",
        actions: "Fixed",
        outcome: "RESOLVED",
      },
    );
    await writer.writeEpisode(
      { ...base, surface: "CRM" },
      {
        sourceType: "CRM_LEAD",
        sourceId: "shared-id",
        problem: "CRM surface case",
        actions: "Quoted",
        outcome: "WON",
      },
    );
    const supportHits = await store.searchEpisodic(
      { organizationId: org, surface: "SUPPORT" },
      { limit: 5, queryText: "case" },
    );
    expect(supportHits.every((h) => h.text.includes("Support surface"))).toBe(true);
    expect(supportHits.some((h) => h.text.includes("CRM surface"))).toBe(false);

    const forgetSupport = await store.invalidateEpisode(
      { organizationId: org, surface: "SUPPORT" },
      "SUPPORT_ITEM",
      "shared-id",
    );
    expect(forgetSupport).toBe(1);
    const crmHits = await store.searchEpisodic(
      { organizationId: org, surface: "CRM" },
      { limit: 5, queryText: "case" },
    );
    expect(crmHits.some((h) => h.text.includes("CRM surface"))).toBe(true);
    expect(crmHits.some((h) => h.text.includes("Outcome: INVALIDATED"))).toBe(false);
  });
});