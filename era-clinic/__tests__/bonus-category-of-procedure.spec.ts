import { categoryOfProcedure } from "@/domain/reports/bonus-compute";

describe("bonus categoryOfProcedure", () => {
  it("maps common Nafta physio SKUs that used to fall through as null", () => {
    expect(categoryOfProcedure("SVC-OZONTERAPIYA", "Ozonterapiya")).toBe("physio");
    expect(categoryOfProcedure("SVC-INQALYASIYA", "İnqalyasiya")).toBe("physio");
    expect(categoryOfProcedure("SVC-DARSONVAL", "Дарсонваль")).toBe("physio");
    expect(categoryOfProcedure("SVC-MAQNITOTERAPIYA", "Maqnitoterapiya (Düz)")).toBe("physio");
    expect(categoryOfProcedure("SVC-ELEKTRO-TERAPIYA", "Электротерапия")).toBe("physio");
  });

  it("keeps massage and lab lanes", () => {
    expect(categoryOfProcedure("SVC-KLASSIK-MASSAJ", "Klasik massaj")).toBe("massage");
    expect(categoryOfProcedure("LAB-CBC", "CBC")).toBe("lab");
  });

  it("maps consultations, exercise, cosmetics, and ultrasound that the name regex used to drop", () => {
    expect(categoryOfProcedure("VISIT-GP", "Terapevt qəbulu")).toBe("consult");
    expect(categoryOfProcedure("SVC-KINEZIOTERAPIYA", "Kinezioterapiya")).toBe("lfk");
    expect(categoryOfProcedure("SVC-BIOREVITALIZASIYA", "Biorevitalizasiya", { department: "Косметолог" })).toBe("cosmo");
    expect(categoryOfProcedure("USG-KIDNEY", "USM Böyrəklər")).toBe("func");
    expect(categoryOfProcedure("CARDIO-ECHO", "EXO KQ")).toBe("func");
    expect(categoryOfProcedure("SVC-HIDROMASAJ-VANNASI", "Hidromasaj vannası")).toBe("physio");
  });

  it("keeps an unknown paid extra on the other column", () => {
    expect(categoryOfProcedure("SVC-HICAMA-1-BANKA", "Hicama 1 Banka")).toBe("other");
  });

  it("lets modality and catalog kind override a vague name", () => {
    expect(categoryOfProcedure("X-1", "Study", { modalityKind: "functional" })).toBe("func");
    expect(categoryOfProcedure("X-2", "Panel", { catalogKind: "LAB" })).toBe("lab");
    expect(categoryOfProcedure("X-3", "Slot", { catalogKind: "VISIT" })).toBe("consult");
  });
});
