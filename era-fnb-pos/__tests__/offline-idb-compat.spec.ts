import { OFFLINE_DB_VERSION } from "@/lib/offline/offline-idb";

describe("offline IndexedDB shared version", () => {
  it("uses version 3 for catalog and action queue modules", () => {
    expect(OFFLINE_DB_VERSION).toBe(3);
    const queueSrc = require("fs").readFileSync(
      require("path").join(__dirname, "../src/lib/offline-queue.ts"),
      "utf8",
    );
    const catalogSrc = require("fs").readFileSync(
      require("path").join(__dirname, "../src/lib/offline/catalog-cache.ts"),
      "utf8",
    );
    expect(queueSrc).toContain("openOfflineDb");
    expect(catalogSrc).toContain("openOfflineDb");
    expect(queueSrc).not.toMatch(/OFFLINE_DB_VERSION\s*=\s*4/);
    expect(catalogSrc).not.toMatch(/DB_VERSION\s*=\s*4/);
  });
});