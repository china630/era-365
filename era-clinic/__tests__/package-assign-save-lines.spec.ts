import {
  cancelAssignFormSlot,
  linesForPackageSave,
  openAssignFormSlot,
  packageAssignDraftAfterCommit,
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

  it("openForm and openCatalogLine ignore another code while a form is open", () => {
    const open = {
      formCode: "SVC-BATH-4",
      formBurnPool: "BATH_POOL",
      formQty: 10,
      paramsKey: "oturaq",
    };
    const other = {
      formCode: "SVC-ULTRA",
      formBurnPool: null,
      formQty: 11,
      paramsKey: "plain",
    };
    const next = openAssignFormSlot(open, other);
    expect(next).toBe(open);
    expect(next.formCode).toBe("SVC-BATH-4");
    expect(next.formQty).toBe(10);
    expect(next.paramsKey).toBe("oturaq");
  });

  it("form cancel clears only the open form and keeps two bath lines", () => {
    const draft = [
      { procedureCode: "SVC-BATH-4", qty: 4, paramsKey: "oturaq" },
      { procedureCode: "SVC-BATH-4", qty: 6, paramsKey: "tam" },
    ];
    const extraDraft = [{ procedureCode: "SVC-EXTRA", qty: 1 }];
    const next = cancelAssignFormSlot({
      form: { formCode: "SVC-IR", formBurnPool: null, formQty: 3, paramsKey: "zone" },
      draft,
      extraDraft,
    });
    expect(next.form).toEqual({
      formCode: null,
      formBurnPool: null,
      formQty: 1,
      paramsKey: "",
    });
    expect(next.draft).toBe(draft);
    expect(next.extraDraft).toBe(extraDraft);
  });

  it("keeps unplaced lines in the form and drops lines that were saved", () => {
    const posted = [darsonval, bath, ultra, magnet, infrared];
    const kept = retainUnplacedDraft(posted, [
      { procedureCode: "SVC-MAGNET", qty: 10, burnPoolCode: null },
      { procedureCode: "SVC-IR", qty: 12, burnPoolCode: null },
    ]);
    expect(kept.map((row) => row.procedureCode)).toEqual(["SVC-MAGNET", "SVC-IR"]);
  });

  it("keeps pending cuts when the commit fails and clears them only after success", () => {
    const lines = [darsonval, bath];
    const failed = packageAssignDraftAfterCommit({ ok: false, lines, unplaced: [] });
    expect(failed.clearCuts).toBe(false);
    expect(failed.draft).toEqual(lines);
    const saved = packageAssignDraftAfterCommit({
      ok: true,
      lines,
      unplaced: [{ procedureCode: "SVC-BATH-4", qty: 10, burnPoolCode: "BATH_POOL" }],
    });
    expect(saved.clearCuts).toBe(true);
    expect(saved.draft.map((row) => row.procedureCode)).toEqual(["SVC-BATH-4"]);
  });
});
