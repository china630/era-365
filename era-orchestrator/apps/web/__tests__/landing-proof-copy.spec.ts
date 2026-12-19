import fs from "node:fs";
import path from "node:path";
import { getLandingHomeV3Copy } from "../lib/i18n/landing-home-v3-copy";

const PLACEHOLDER_SNIPPETS = [
  "Real customer data needed from Chingiz",
  "Çingizdən real məlumat lazımdır",
  "Нужны реальные данные от Чингиза",
];

describe("landing home proof clients", () => {
  it.each(["az", "ru", "en"] as const)("lists Nafta as a live client in %s", (locale) => {
    const copy = getLandingHomeV3Copy(locale);
    expect(copy.proof.clients.length).toBeGreaterThan(0);
    const nafta = copy.proof.clients.find((client) => client.href === "https://nafta.az");
    expect(nafta).toBeDefined();
    expect(nafta?.siteLabel).toBe("NAFTA.az");
    expect(nafta?.name.trim().length).toBeGreaterThan(0);
    expect(nafta?.location.trim().length).toBeGreaterThan(0);
    expect(nafta?.sector.trim().length).toBeGreaterThan(0);
    const blob = JSON.stringify(copy.proof);
    for (const snippet of PLACEHOLDER_SNIPPETS) {
      expect(blob).not.toContain(snippet);
    }
  });

  it("does not keep the Chingiz placeholder component or copy field", () => {
    const root = path.join(__dirname, "..");
    const copySrc = fs.readFileSync(path.join(root, "lib/i18n/landing-home-v3-copy.ts"), "utf8");
    const viewSrc = fs.readFileSync(path.join(root, "components/landing/landing-page-view.tsx"), "utf8");
    expect(copySrc).not.toContain("placeholder:");
    expect(viewSrc).toContain("LandingProof");
    expect(viewSrc).not.toContain("LandingProofPlaceholder");
    expect(fs.existsSync(path.join(root, "components/landing/landing-proof-placeholder.tsx"))).toBe(
      false,
    );
    expect(fs.existsSync(path.join(root, "components/landing/landing-proof.tsx"))).toBe(true);
  });
});
