import {
  linesForPackageSave,
  retainUnplacedDraft,
} from "@/domain/sanatorium/package-assign-save-lines";

const regime = () => "";

describe("package Saxla lines", () => {
  const darsonval = {
    key: "darsonval",
    procedureCode: "SVC-DARSONVAL",
    procedureName: "Darsonval",
    qty: 12,
    burnPoolCode: null as string | null,
  };
  const bath = {
    key: "bath",
    procedureCode: "SVC-BATH-4",
    procedureName: "Bath",
    qty: 10,
    burnPoolCode: "BATH_POOL",
  };
  const ultra = {
    key: "ultra",
    procedureCode: "SVC-ULTRA",
    procedureName: "Ultraphonophoresis",
    qty: 11,
    burnPoolCode: null as string | null,
  };
  const magnet = {
    key: "magnet",
    procedureCode: "SVC-MAGNET",
    procedureName: "Magnetotherapy",
    qty: 10,
    burnPoolCode: null as string | null,
  };
  const infrared = {
    key: "ir",
    procedureCode: "SVC-IR",
    procedureName: "Infrared",
    qty: 12,
    burnPoolCode: null as string | null,
  };

  it("posts only the committed draft when the open form was replaced and never stashed", () => {
    // Prod 12:06: staff stepped through several procedures in the one form slot.
    // Only darsonval had been committed; the slot was empty by Saxla. lineCount=1.
    const posted = linesForPackageSave([darsonval], null, regime);
    expect(posted.map((row) => row.procedureCode)).toEqual(["SVC-DARSONVAL"]);
    expect(posted).toHaveLength(1);
  });

  it("stashing the open form before the next + sends every selected line in one Saxla", () => {
    let draft = linesForPackageSave([darsonval], bath, regime);
    draft = linesForPackageSave(draft, ultra, regime);
    draft = linesForPackageSave(draft, magnet, regime);
    const posted = linesForPackageSave(draft, infrared, regime);
    expect(posted.map((row) => ({ code: row.procedureCode, qty: row.qty }))).toEqual([
      { code: "SVC-DARSONVAL", qty: 12 },
      { code: "SVC-BATH-4", qty: 10 },
      { code: "SVC-ULTRA", qty: 11 },
      { code: "SVC-MAGNET", qty: 10 },
      { code: "SVC-IR", qty: 12 },
    ]);
  });

  it("keeps unplaced lines in the form and drops lines that were saved", () => {
    const posted = [darsonval, bath, ultra, magnet, infrared];
    const kept = retainUnplacedDraft(posted, [
      { procedureCode: "SVC-MAGNET", qty: 10, burnPoolCode: null },
      { procedureCode: "SVC-IR", qty: 12, burnPoolCode: null },
    ]);
    expect(kept.map((row) => row.procedureCode)).toEqual(["SVC-MAGNET", "SVC-IR"]);
  });
});
