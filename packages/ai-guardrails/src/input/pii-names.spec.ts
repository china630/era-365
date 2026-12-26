import { detectPiiSpans, maskPii } from "./pii-detectors";

const FULL_PROFILE = new Set([
  "secrets",
  "cards",
  "fin",
  "passport",
  "voen",
  "iban",
  "phone",
  "email",
  "presidio_names",
]);

describe("presidio_names detection", () => {
  function expectFullNameMasked(text: string, parts: string[]) {
    const masked = maskPii(text, ["presidio_names"], "model").text;
    for (const part of parts) {
      expect(masked).not.toContain(part);
    }
    expect(masked).toMatch(/\[PII:NAME:\d+\]/);
  }

  it("masks Latin full names", () => {
    expectFullNameMasked("Please contact Ivan Petrov about billing.", ["Ivan", "Petrov"]);
  });

  it("masks names after English role prefix", () => {
    expectFullNameMasked("Client Ivan Petrov wrote about billing.", ["Ivan", "Petrov"]);
    expect(maskPii("Client Ivan Petrov wrote", ["presidio_names"], "model").text).toMatch(
      /^Client /,
    );
  });

  it("masks Cyrillic full names and after role prefix", () => {
    expectFullNameMasked("Менеджер Чингиз Ширинов перезвонит.", ["Чингиз", "Ширинов"]);
    expectFullNameMasked("Клиент Чингиз Ширинов позвонил.", ["Чингиз", "Ширинов"]);
  });

  it("masks Azerbaijani full names including extended Latin", () => {
    expectFullNameMasked("Əlaqə üçün Əli Məmmədov yazın.", ["Əli", "Məmmədov"]);
    expectFullNameMasked("Müştəri Elçin Əliyev müraciət etdi.", ["Elçin", "Əliyev"]);
    expectFullNameMasked("Aygün Qasımova zəng edəcək.", ["Aygün", "Qasımova"]);
  });

  it("does not mask ERA product and business phrases", () => {
    const samples = [
      "Use Hotel PMS for reservations",
      "Database is PostgreSQL",
      "Open Support Chat in ERA 365",
      "Sales Invoice line item",
      "Room Type configuration",
      "Reset Password flow",
      "Knowledge Base article",
      "Google Workspace SSO",
    ];
    for (const text of samples) {
      const spans = detectPiiSpans(text, FULL_PROFILE);
      const nameSpans = spans.filter((s) => s.kind === "NAME");
      expect(nameSpans).toHaveLength(0);
    }
  });

  it("still masks emails, phones, and cards alongside names", () => {
    const text =
      "Ivan Petrov paid with 4242424242424242, email user@example.com, +994501112233";
    const masked = maskPii(
      text,
      ["presidio_names", "cards", "email", "phone"],
      "model",
    ).text;
    expect(masked).not.toContain("Ivan");
    expect(masked).not.toContain("Petrov");
    expect(masked).not.toContain("4242424242424242");
    expect(masked).not.toContain("user@example.com");
    expect(masked).not.toContain("+994501112233");
  });
});