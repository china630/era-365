import { SupportGeminiClient } from "./support-gemini.client";

describe("Gemini support fallback", () => {
  it("does not call the network when the key is missing", async () => {
    let called = false;
    const client = new SupportGeminiClient(async () => {
      called = true;
      return { ok: true, json: async () => ({}) };
    });
    const result = await client.complete({
      apiKey: "  ",
      model: "gemini-2.5-flash",
      system: "system",
      user: "user",
      fallback: "SAFE_REPLY",
    });
    expect(called).toBe(false);
    expect(result).toEqual({ text: "SAFE_REPLY", source: "fallback" });
  });

  it("returns the fallback when the request throws", async () => {
    const client = new SupportGeminiClient(async () => {
      throw new Error("network down");
    });
    const result = await client.complete({
      apiKey: "test-key",
      model: "gemini-2.5-pro",
      system: "system",
      user: "user",
      fallback: "SAFE_REPLY",
    });
    expect(result.source).toBe("fallback");
    expect(result.text).toBe("SAFE_REPLY");
  });

  it("reads the model text and does not put the key in the url", async () => {
    let seenUrl = "";
    const client = new SupportGeminiClient(async (url, init) => {
      seenUrl = url;
      expect(init.headers["x-goog-api-key"]).toBe("test-key");
      return {
        ok: true,
        json: async () => ({ candidates: [{ content: { parts: [{ text: "{\"reply\":\"ok\"}" }] } }] }),
      };
    });
    const result = await client.complete({
      apiKey: "test-key",
      model: "gemini-2.5-flash",
      system: "system",
      user: "user",
      fallback: "SAFE_REPLY",
      json: true,
    });
    expect(result.source).toBe("gemini");
    expect(result.text).toContain("reply");
    expect(seenUrl).not.toContain("test-key");
  });
});
