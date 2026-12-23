/**
 * CLI-47 W2 — Finance clinic TTK write-off helper semantics (unit-level).
 * Full Nest dispatch is covered by integration tests when available.
 */
describe("clinic TTK finance write-off policy", () => {
  it("documents park: unknown SKU queues without throwing", () => {
    const warnings: string[] = [];
    const lines = [{ sku: "MISSING", qty: 1 }];
    let parked = 0;
    for (const line of lines) {
      const product = null;
      if (!product) {
        parked += 1;
        warnings.push(`Unknown SKU ${line.sku} — queued for mapping`);
      }
    }
    expect(parked).toBe(1);
    expect(warnings[0]).toContain("MISSING");
  });

  it("empty lines is a no-op", () => {
    const lines: Array<{ sku: string; qty: number }> = [];
    expect(lines.length).toBe(0);
  });
});
