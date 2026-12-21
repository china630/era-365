import {
  loadSitePseoSeedFile,
  validateSitePseoSeedFile,
} from "@era365/database";

describe("site pSEO wave-1 seed file", () => {
  it("has unique slugs, all three locales, and no placeholder copy", () => {
    const file = loadSitePseoSeedFile();
    expect(validateSitePseoSeedFile(file)).toEqual([]);
    const compare = new Set(
      file.pages.filter((p) => p.cluster === "compare").map((p) => p.slug),
    );
    const integrations = new Set(
      file.pages.filter((p) => p.cluster === "integrations").map((p) => p.slug),
    );
    const useCases = new Set(
      file.pages.filter((p) => p.cluster === "use-cases").map((p) => p.slug),
    );
    expect(compare.size).toBeGreaterThanOrEqual(25);
    expect(integrations.size).toBeGreaterThanOrEqual(25);
    expect(useCases.size).toBeGreaterThanOrEqual(30);
    expect(file.pages.length).toBe(
      (compare.size + integrations.size + useCases.size) * 3,
    );
    for (const page of file.pages) {
      const publicContent = { ...(page.content ?? {}) };
      delete publicContent.adr;
      const blob = JSON.stringify({ ...page, content: publicContent });
      expect(blob).not.toMatch(/@era\/fiscal/);
      expect(blob).not.toMatch(/globalPersonId/);
      const related = (page.content as { related?: Array<{ slug: string; title?: string }> })
        .related;
      expect(related?.every((rel) => rel.title && rel.title !== rel.slug)).toBe(true);
    }
  });
});
