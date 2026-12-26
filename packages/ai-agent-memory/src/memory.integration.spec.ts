import { detectPiiSpans, defaultGuardrailsConfig } from "@era/ai-guardrails";
import { createHashEmbeddingProvider } from "./embedding/hash-embed";
import { MemoryReader } from "./memory-reader";
import { MemoryWriter } from "./memory-writer";
import { MemoryScopeError } from "./scope";
import { InMemoryVectorMemoryStore } from "./store/in-memory-store";
import type { GuardContext, MemoryAuditSink } from "./types";

const orgA = "11111111-1111-4111-8111-111111111111";
const orgB = "22222222-2222-4222-8222-222222222222";

function guardCtx(organizationId: string | null): GuardContext {
  return {
    surface: "SUPPORT",
    organizationId,
    actor: { kind: "STAFF", userId: "u1" },
    channel: "IN_APP",
    locale: "en",
    conversationId: "conv-1",
    requestId: "req-1",
  };
}

function buildStack(audit?: MemoryAuditSink) {
  const store = new InMemoryVectorMemoryStore({ dimensions: 32 });
  const embeddings = createHashEmbeddingProvider(32);
  const writer = new MemoryWriter({ store, embeddings, audit });
  const reader = new MemoryReader({ store, embeddings, audit });
  return { store, writer, reader };
}

describe("@era/ai-agent-memory integration", () => {
  it("rejects tenant episodic retrieve without organizationId", async () => {
    const { reader } = buildStack();
    await expect(
      reader.retrieve(guardCtx(null), { text: "refund policy" }, { maxChars: 4000 }),
    ).rejects.toBeInstanceOf(MemoryScopeError);
  });

  it("does not return org A episodes in org B context", async () => {
    const { writer, reader } = buildStack();
    await writer.writeEpisode(guardCtx(orgA), {
      sourceType: "SUPPORT_ITEM",
      sourceId: "item-a",
      problem: "UniqueOrgAKeyword billing outage",
      actions: "Restarted service",
      outcome: "RESOLVED",
    });
    await writer.writeEpisode(guardCtx(orgB), {
      sourceType: "SUPPORT_ITEM",
      sourceId: "item-b",
      problem: "Unrelated topic",
      actions: "Sent FAQ",
      outcome: "RESOLVED",
    });
    const hits = await reader.retrieve(
      guardCtx(orgB),
      { text: "UniqueOrgAKeyword billing" },
      { maxChars: 8000, episodicMax: 5 },
    );
    const episodic = hits.filter((h) => h.kind === "EPISODIC");
    expect(episodic.some((h) => h.text.includes("UniqueOrgAKeyword"))).toBe(false);
    expect(episodic.some((h) => h.text.includes("Unrelated topic"))).toBe(true);
  });

  it("redacts PII before episodic write", async () => {
    const { writer, reader } = buildStack();
    const rawProblem =
      "Client email user@example.com phone +994501234567 FIN 1234567 wrote about card 4111111111111111";
    await writer.writeEpisode(guardCtx(orgA), {
      sourceType: "SUPPORT_CONVERSATION",
      sourceId: "c1",
      problem: rawProblem,
      actions: "Reset password",
      outcome: "RESOLVED",
    });
    const hits = await reader.retrieve(
      guardCtx(orgA),
      { text: "password" },
      { maxChars: 5000 },
    );
    const text = hits.map((h) => h.text).join("\n");
    const spans = detectPiiSpans(text, new Set(defaultGuardrailsConfig().pii.profile));
    expect(spans.length).toBe(0);
    expect(text).not.toContain("user@example.com");
    expect(text).not.toContain("4111111111111111");
  });

  it("wraps retrieved memory in untrusted-memory tags", async () => {
    const { writer, reader } = buildStack();
    await writer.writeSemantic(guardCtx(orgA), {
      sourcePath: "docs/faq.md",
      title: "FAQ",
      content: "How to reset password",
      contentHash: "hash-1",
      version: 1,
    });
    const hits = await reader.retrieve(
      guardCtx(orgA),
      { text: "reset password", kinds: ["SEMANTIC"] },
      { maxChars: 5000 },
    );
    expect(hits[0]?.text).toMatch(/<untrusted-memory>/);
  });

  it("prunes expired episodes only for the scoped organization", async () => {
    const { writer, reader } = buildStack();
    const past = new Date(Date.now() - 86_400_000);
    await writer.writeEpisode(guardCtx(orgB), {
      sourceType: "SUPPORT_ITEM",
      sourceId: "other-org",
      problem: "Org B retained",
      actions: "Done",
      outcome: "RESOLVED",
    });
    await writer.writeEpisode(guardCtx(orgA), {
      sourceType: "SUPPORT_ITEM",
      sourceId: "old",
      problem: "Expired case",
      actions: "Done",
      outcome: "RESOLVED",
      expiresAt: past,
    });
    const result = await writer.pruneExpired(guardCtx(orgA), new Date());
    expect(result.episodes).toBe(1);
    const orgBHits = await reader.retrieve(
      guardCtx(orgB),
      { text: "Org B retained" },
      { maxChars: 4000 },
    );
    expect(orgBHits.some((h) => h.text.includes("Org B retained"))).toBe(true);
  });

  it("records audit without raw text", async () => {
    const events: unknown[] = [];
    const audit: MemoryAuditSink = {
      record: (e) => {
        events.push(e);
      },
    };
    const { writer, reader } = buildStack(audit);
    await writer.writeEpisode(guardCtx(orgA), {
      sourceType: "SUPPORT_ITEM",
      sourceId: "aud",
      problem: "Audit trail case",
      actions: "Fixed",
      outcome: "RESOLVED",
    });
    await reader.retrieve(guardCtx(orgA), { text: "audit" }, { maxChars: 3000 });
    expect(events.length).toBeGreaterThanOrEqual(2);
    for (const ev of events) {
      expect(JSON.stringify(ev)).not.toContain("Audit trail case");
    }
  });

  it("limits episodic hits to top 3 after ranking", async () => {
    const { writer, reader } = buildStack();
    for (let i = 0; i < 6; i++) {
      await writer.writeEpisode(guardCtx(orgA), {
        sourceType: "SUPPORT_ITEM",
        sourceId: `bulk-${i}`,
        problem: `SharedKeyword case number ${i}`,
        actions: "Steps",
        outcome: "RESOLVED",
      });
    }
    const hits = await reader.retrieve(
      guardCtx(orgA),
      { text: "SharedKeyword" },
      { maxChars: 50_000, episodicMax: 10 },
    );
    const episodic = hits.filter((h) => h.kind === "EPISODIC");
    expect(episodic.length).toBeLessThanOrEqual(3);
  });
});