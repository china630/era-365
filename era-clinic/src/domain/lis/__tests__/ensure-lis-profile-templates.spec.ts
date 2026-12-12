import path from "node:path";

const upsert = jest.fn(async (_args: {
  where: { key_version: { key: string } };
  create: { key: string; bodyJson: string };
  update: { bodyJson: string };
}) => ({}));

jest.mock("@/lib/prisma", () => ({
  prisma: { lisProfileTemplate: { upsert } },
}));

import { syncLisProfileTemplatesFromCatalog } from "@/domain/lis/lis-profile-template.service";

describe("lis profile template catalog sync", () => {
  beforeEach(() => {
    upsert.mockClear();
  });

  it("upserts built-in templates including Mindray BS-240Pro and Finecare", async () => {
    const catalogPath = path.resolve(
      __dirname,
      "../../../../prisma/seed-data/lis-profile-templates/catalog.json",
    );
    const out = await syncLisProfileTemplatesFromCatalog({ catalogPath });
    expect(out.upserted).toBeGreaterThan(5);
    const keys = upsert.mock.calls.map((call) => call[0]?.create.key);
    expect(keys).toEqual(expect.arrayContaining([
      "mindray.bs-240pro.hl7v231",
      "orphee.mythic18.c2",
      "wondfo.finecare-plus.capture",
    ]));
    const first = upsert.mock.calls[0]?.[0];
    expect(first?.where.key_version.key).toBe(first?.create.key);
    expect(first?.update.bodyJson).toBe(first?.create.bodyJson);
  });
});