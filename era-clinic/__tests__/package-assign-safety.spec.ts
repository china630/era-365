import { readFileSync } from "node:fs";
import { join } from "node:path";
import { eligibleSkusForPool } from "../src/domain/sanatorium/package-assign.service";
import { mergeDraft, mergeDraftNotes } from "../src/domain/sanatorium/package-assign-draft";
import {
  PACKAGE_ASSIGN_ERROR_KEYS,
  mapPackageAssignError,
} from "../src/domain/sanatorium/package-assign-error-i18n";
import { contraindicatedBodyParts } from "../src/domain/sanatorium/contraindication-guard";

const LOCALES = ["az", "ru", "en"] as const;

function patientCard(locale: (typeof LOCALES)[number]): Record<string, unknown> {
  const file = join(__dirname, "..", "messages", `${locale}.json`);
  const doc = JSON.parse(readFileSync(file, "utf8")) as { patientCard: Record<string, unknown> };
  return doc.patientCard;
}

describe("package assign error i18n", () => {
  it("maps every server code to a non-empty az, ru and en string", () => {
    const cards = Object.fromEntries(LOCALES.map((locale) => [locale, patientCard(locale)])) as Record<
      (typeof LOCALES)[number],
      Record<string, unknown>
    >;
    for (const key of Object.values(PACKAGE_ASSIGN_ERROR_KEYS)) {
      for (const locale of LOCALES) {
        const value = cards[locale][key];
        expect(typeof value).toBe("string");
        expect(String(value).trim().length).toBeGreaterThan(0);
      }
    }
  });

  it("puts the blocked body part into the contraindication text", () => {
    const text = mapPackageAssignError(
      "CONTRAINDICATED",
      "Contraindicated: BACK",
      (_key, values) => `part=${String(values?.part ?? "")}`,
    );
    expect(text).toBe("part=BACK");
  });
});

describe("mergeDraft notes", () => {
  const left = {
    key: "a",
    procedureCode: "MASSAGE",
    qty: 2,
    note: "first note",
    regimeKey: "rk",
  };
  const right = {
    key: "b",
    procedureCode: "MASSAGE",
    qty: 1,
    note: "second note",
    regimeKey: "rk",
  };

  it("keeps both notes when the same regime is merged", () => {
    const merged = mergeDraft([left], right);
    expect(merged).toHaveLength(1);
    expect(merged[0]?.qty).toBe(3);
    expect(merged[0]?.note).toBe("first note\nsecond note");
  });

  it("does not duplicate an identical note", () => {
    expect(mergeDraftNotes("same", "same")).toBe("same");
    expect(mergeDraftNotes("", "only")).toBe("only");
  });

  it("keeps separate rows when the regime differs", () => {
    const merged = mergeDraft([left], { ...right, regimeKey: "other" });
    expect(merged).toHaveLength(2);
  });
});

describe("inactive catalog SKUs", () => {
  it("drops a switched-off procedure from a pool", () => {
    const eligible = eligibleSkusForPool("PARAFFIN_POOL", [], [
      { code: "PARAFFIN_NECK", name: "Paraffin neck", active: true },
      { code: "PARAFFIN_BACK", name: "Paraffin back", active: false },
    ]);
    expect(eligible.map((row) => row.code)).toEqual(["PARAFFIN_NECK"]);
  });
});

describe("contraindication predicate", () => {
  it("matches the procedure part and a site coarse part, and not every part under FULL_BODY", () => {
    const blocked = new Set(["BACK", "FULL_BODY"]);
    expect(
      contraindicatedBodyParts({
        typeBodyPart: "NECK",
        siteCoarse: [["BACK"]],
        blocked,
      }),
    ).toEqual(["BACK"]);
    expect(
      contraindicatedBodyParts({
        typeBodyPart: "FULL_BODY",
        siteCoarse: [],
        blocked: new Set(["FULL_BODY"]),
      }),
    ).toEqual(["FULL_BODY"]);
    expect(
      contraindicatedBodyParts({
        typeBodyPart: "ARM_LEFT",
        siteCoarse: [["ARM_LEFT"]],
        blocked: new Set(["FULL_BODY"]),
      }),
    ).toEqual([]);
  });
});
