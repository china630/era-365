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
  it("masks Latin full names", () => {
    const text = "Please contact Ivan Petrov about billing.";
    const masked = maskPii(text, ["presidio_names"], "model").text;
    expect(masked).not.toContain("Ivan Petrov");
    expect(masked).toMatch(/\[PII:NAME:\d+\]/);
  });

  it("masks Cyrillic full names", () => {
    const text = "Менеджер Чингиз Ширинов перезвонит.";
    const masked = maskPii(text, ["presidio_names"], "model").text;
    expect(masked).not.toContain("Чингиз Ширинов");
  });

  it("masks Azerbaijani full names", () => {
    const text = "Əlaqə üçün Əli Məmmədov yazın.";
    const masked = maskPii(text, ["presidio_names"], "model").text;
    expect(masked).not.toContain("Əli Məmmədov");
  });

  it("does not mask ERA product and technical phrases", () => {
    const samples = [
      "Use Hotel PMS for reservations",
      "Database is PostgreSQL",
      "Open Support Chat in ERA 365",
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
    expect(masked).not.toContain("Ivan Petrov");
    expect(masked).not.toContain("4242424242424242");
    expect(masked).not.toContain("user@example.com");
    expect(masked).not.toContain("+994501112233");
  });
});