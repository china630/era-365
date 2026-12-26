import { createHashEmbeddingProvider } from "@era/ai-agent-memory";
import { MemoryReader } from "@era/ai-agent-memory";
import { MemoryWriter } from "@era/ai-agent-memory";
import { InMemoryVectorMemoryStore } from "@era/ai-agent-memory";
import { buildEpisodeProblemsByOrganization } from "./support-memory-episode";

const orgA = "11111111-1111-4111-8111-111111111111";
const orgB = "22222222-2222-4222-8222-222222222222";

describe("support-memory-episode", () => {
  it("never maps another org message into a tenant problem blob", () => {
    const problems = buildEpisodeProblemsByOrganization([
      { organizationId: orgA, messageBody: "UniqueOrgAKeyword from reporter A" },
      { organizationId: orgB, messageBody: "UniqueOrgBKeyword from reporter B" },
    ]);
    expect(problems.get(orgA)).toContain("UniqueOrgAKeyword");
    expect(problems.get(orgA)).not.toContain("UniqueOrgBKeyword");
    expect(problems.get(orgB)).toContain("UniqueOrgBKeyword");
    expect(problems.get(orgB)).not.toContain("UniqueOrgAKeyword");
    expect(problems.get(orgB)).not.toContain("shared item description from org A");
  });

  it("closing a cross-org item does not write org A text into org B episodic memory", async () => {
    const store = new InMemoryVectorMemoryStore({ dimensions: 8 });
    const embeddings = createHashEmbeddingProvider(8);
    const writer = new MemoryWriter({ store, embeddings });
    const reader = new MemoryReader({ store, embeddings });
    const itemId = "cross-org-item";
    const sharedBadDescription = "UniqueOrgAKeyword leakage from item.description";
    const problems = buildEpisodeProblemsByOrganization([
      { organizationId: orgA, messageBody: "UniqueOrgAKeyword reporter message" },
      { organizationId: orgB, messageBody: "benign org B reporter text" },
    ]);
    const guardBase = {
      surface: "SUPPORT" as const,
      actor: { kind: "STAFF" as const, userId: "u1" },
      channel: "IN_APP" as const,
      locale: "en" as const,
      conversationId: "c1",
      requestId: "r1",
    };
    for (const [organizationId, problem] of problems) {
      expect(problem).not.toBe(sharedBadDescription);
      await writer.writeEpisode(
        { ...guardBase, organizationId },
        {
          sourceType: "SUPPORT_ITEM",
          sourceId: itemId,
          problem,
          actions: "closed",
          outcome: "RESOLVED",
        },
      );
    }
    const orgBHits = await reader.retrieve(
      { ...guardBase, organizationId: orgB },
      { text: "org B" },
      { maxChars: 8000 },
    );
    const blob = orgBHits.map((h) => h.text).join(" ");
    expect(blob).not.toContain("UniqueOrgAKeyword");
    expect(blob).toContain("benign org B");
  });
});