import { classifyHeuristic, parseChatDecision, pickDuplicate, supportFingerprint } from "./support-classify";
import { conversationVisibleTo } from "./support.types";

describe("support classification", () => {
  it("marks an outage as a critical bug", () => {
    expect(classifyHeuristic("production down for every till")).toMatchObject({
      category: "CRITICAL_INCIDENT",
      severity: "CRITICAL",
      itemType: "BUG",
    });
  });

  it("marks a broken screen as a bug", () => {
    expect(classifyHeuristic("checkout button işləmir")).toMatchObject({
      category: "BUG",
      itemType: "BUG",
    });
  });

  it("marks a request as a feature", () => {
    expect(classifyHeuristic("хотели бы добавить экспорт")).toMatchObject({
      category: "FEATURE",
      itemType: "FEATURE",
    });
  });

  it("leaves a how-to as a question", () => {
    expect(classifyHeuristic("how do I open the day")).toMatchObject({
      category: "QUESTION",
      itemType: null,
    });
  });

  it("falls back when the model payload is not json", () => {
    const decision = parseChatDecision("not json", "how do I open the day", "en");
    expect(decision.source).toBe("heuristic");
    expect(decision.category).toBe("QUESTION");
    expect(decision.reply).toContain("recorded");
  });
});

describe("support tenancy", () => {
  const user = { sub: "user-1", organizationId: "org-1" };
  const row = { userId: "user-1", organizationId: "org-1" };

  it("shows a thread only to the same user in the same organization", () => {
    expect(conversationVisibleTo(user, row)).toBe(true);
    expect(conversationVisibleTo(user, { ...row, userId: "user-2" })).toBe(false);
    expect(conversationVisibleTo(user, { ...row, organizationId: "org-2" })).toBe(false);
    expect(conversationVisibleTo({ sub: "user-1", organizationId: null }, { userId: "user-1", organizationId: "org-1" })).toBe(false);
  });
});

describe("support deduplication", () => {
  const satellite = "clinic";
  const text = "checkout button fails on the invoice screen";
  const existing = [
    {
      id: "item-1",
      type: "BUG",
      satellite,
      status: "NEW",
      fingerprint: supportFingerprint("BUG", satellite, text),
      title: "checkout button fails",
      description: "invoice screen",
    },
  ];

  it("matches the same fingerprint", () => {
    expect(pickDuplicate(text, "BUG", satellite, existing)?.id).toBe("item-1");
  });

  it("does not merge a feature into a bug", () => {
    expect(pickDuplicate(text, "FEATURE", satellite, existing)).toBeNull();
  });

  it("does not merge an unrelated report", () => {
    const other = [{ ...existing[0], fingerprint: "different", title: "warehouse printer", description: "jam overnight on the loading dock" }];
    expect(pickDuplicate("checkout button fails on the invoice screen", "BUG", satellite, other)).toBeNull();
  });
});
