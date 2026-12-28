import {
  ibanMod97Ok,
  luhnOk,
  maskPii,
  redactForModelProfile,
  redactSecretsAndCards,
} from "./pii-detectors";
import { unmaskPlaceholders } from "./pii-redactor";

const CARD = "4242424242424242";
const SAMPLE = `card ${CARD} Bearer abcdefghijklmnop AIzaSyA1234567890abcdefghij sk-abcdefghijklmnopqrst SECRET_TOKEN=supersecretvalue user@example.com +994501112233`;

describe("layer 1 PII redaction", () => {
  it("mirrors support-redact persistence profile", () => {
    const stored = redactSecretsAndCards(SAMPLE);
    expect(stored).not.toContain(CARD);
    expect(stored).not.toContain("supersecretvalue");
    expect(stored).toContain("user@example.com");
  });

  it("mirrors support-redact model profile", () => {
    const prompt = redactForModelProfile(SAMPLE, [
      "secrets",
      "cards",
      "email",
      "phone",
    ]);
    expect(prompt).not.toContain(CARD);
    expect(prompt).not.toContain("user@example.com");
    expect(prompt).not.toContain("+994501112233");
  });

  it("masks AZ IBAN with mod-97", () => {
    const iban = "GB82WEST12345698765432";
    expect(ibanMod97Ok(iban)).toBe(true);
    const masked = maskPii(`pay ${iban}`, ["iban"], "model");
    expect(masked.text).not.toContain(iban);
    expect(masked.counts.IBAN).toBe(1);
  });

  it("round-trips placeholders within a turn", () => {
    const { text, map } = maskPii("call me at user@example.com", ["email"], "model");
    const restored = unmaskPlaceholders(text, map);
    expect(restored).toContain("user@example.com");
  });

  it("validates cards with Luhn only", () => {
    expect(luhnOk("4242424242424242")).toBe(true);
    expect(luhnOk("1234567890123456")).toBe(false);
  });

  const passportSamples = [
    { label: "English number keyword", text: "passport number C01234567", id: "C01234567" },
    { label: "Cyrillic №", text: "паспорт № AA1234567", id: "AA1234567" },
    { label: "серия паспорта", text: "серия паспорта AA1234567", id: "AA1234567" },
    { label: "comma after label", text: "мой паспорт, AA1234567", id: "AA1234567" },
  ];

  it.each(passportSamples)("masks passport ($label)", ({ text, id }) => {
    const masked = maskPii(text, ["passport"], "model").text;
    expect(masked).not.toContain(id);
  });

  it("does not treat the word number as passport id", () => {
    const masked = maskPii("passport number C01234567", ["passport"], "model").text;
    expect(masked).toMatch(/number/i);
    expect(masked).not.toContain("C01234567");
  });
});