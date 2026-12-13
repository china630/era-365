import { NAFTA_LANE_GATE, normalizeLaneGate } from "@/domain/sanatorium/lane-gate-policy";
import {
  CARD_LIMIT_FIELDS,
  resolveSettingsChip,
  revertEditorSlice,
  settingsFieldChip,
  settingsModalTitleKey,
  SETTINGS_CHIPS,
  laneGateForPatch,
} from "@/domain/settings/settings-page-model";

describe("settings page chips", () => {
  it("lists the seven tabs in order and drops the working-day chip", () => {
    expect(SETTINGS_CHIPS).toEqual([
      "clinic",
      "procedures",
      "labs",
      "money",
      "card",
      "print",
      "system",
    ]);
    expect(SETTINGS_CHIPS).not.toContain("day");
    expect(SETTINGS_CHIPS).not.toContain("working-hours");
  });

  it("opens procedures for the old working-hours and day query values", () => {
    expect(resolveSettingsChip("working-hours")).toBe("procedures");
    expect(resolveSettingsChip("day")).toBe("procedures");
    expect(resolveSettingsChip("finance")).toBe("money");
    expect(resolveSettingsChip("procedures")).toBe("procedures");
    expect(resolveSettingsChip("system")).toBe("system");
    expect(resolveSettingsChip(null)).toBe("clinic");
    expect(resolveSettingsChip("unknown")).toBe("clinic");
  });

  it("names the modal after the open tab", () => {
    expect(settingsModalTitleKey("clinic")).toBe("editClinic");
    expect(settingsModalTitleKey("procedures")).toBe("editProcedures");
    expect(settingsModalTitleKey("money")).toBe("editMoney");
    expect(settingsModalTitleKey("card")).toBe("editCard");
    expect(settingsModalTitleKey("clinic")).not.toBe(settingsModalTitleKey("money"));
  });
});

describe("settings field ownership", () => {
  it("keeps plan page size and the archive flag on the patient card", () => {
    expect(CARD_LIMIT_FIELDS.map((field) => field.key)).toContain("patientCardPlanPageSize");
    expect(settingsFieldChip("patientCardPlanPageSize")).toBe("card");
    expect(settingsFieldChip("patientCardArchiveShowNonExecuted")).toBe("card");
    expect(settingsFieldChip("patientCardArchiveShowNonExecuted")).not.toBe("procedures");
  });

  it("keeps lane gate on procedures and no-show money rules on finance", () => {
    expect(settingsFieldChip("laneGate")).toBe("procedures");
    expect(settingsFieldChip("noShowKeepsCharge")).toBe("money");
    expect(settingsFieldChip("noShowBurnsQuota")).toBe("money");
    expect(settingsFieldChip("capacityWarnPct")).toBe("money");
    expect(settingsFieldChip("hotelFolioRevenueCode")).toBe("money");
  });
});

describe("settings editor draft", () => {
  it("cancel restores lane gate, plan page size, and the archive flag before another save", () => {
    const committed = {
      laneGate: NAFTA_LANE_GATE,
      patientCardPlanPageSize: 25,
      patientCardArchiveShowNonExecuted: true,
    };
    const dirty = {
      laneGate: normalizeLaneGate({
        ...NAFTA_LANE_GATE,
        procedures: { anamnesis: false, complaints: true, diagnoses: true },
      }),
      patientCardPlanPageSize: 40,
      patientCardArchiveShowNonExecuted: false,
    };

    const restored = revertEditorSlice(committed);
    expect(restored).toEqual(committed);
    expect(restored).not.toEqual(dirty);
    expect(restored.laneGate).not.toBe(committed.laneGate);
    expect(laneGateForPatch(restored.laneGate).procedures.anamnesis).toBe(true);
    expect(laneGateForPatch(dirty.laneGate).procedures.anamnesis).toBe(false);
  });
});
