import { bypassLabOrderHttpCache } from "@/lib/lab-order-http-cache";

describe("bypassLabOrderHttpCache", () => {
  it("drops conditional validators and sets Cache-Control no-store", () => {
    const headers: Record<string, string | string[] | undefined> = {
      "if-none-match": 'W/"abc"',
      "if-modified-since": "Thu, 01 Jan 2026 00:00:00 GMT",
    };
    const req = { headers };
    const set: Record<string, string> = {};
    const res = {
      setHeader(name: string, value: string) {
        set[name] = value;
      },
    };

    bypassLabOrderHttpCache(req, res);

    expect(headers["if-none-match"]).toBeUndefined();
    expect(headers["if-modified-since"]).toBeUndefined();
    expect(set["Cache-Control"]).toBe("no-store");
    expect(set.ETag).toMatch(/^W\/"lab-/);
  });
});
