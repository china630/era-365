import { mergeCareTeamPresence } from "@/domain/sanatorium/care-team-presence";

describe("mergeCareTeamPresence", () => {
  it("reuses prev when the boolean is unchanged", () => {
    const prev = { ep1: true, ep2: false };
    expect(mergeCareTeamPresence(prev, "ep1", 1)).toBe(prev);
    expect(mergeCareTeamPresence(prev, "ep2", 0)).toBe(prev);
  });

  it("returns a new object when the episode flag changes", () => {
    const prev = { ep1: false };
    const next = mergeCareTeamPresence(prev, "ep1", 2);
    expect(next).not.toBe(prev);
    expect(next.ep1).toBe(true);
  });
});