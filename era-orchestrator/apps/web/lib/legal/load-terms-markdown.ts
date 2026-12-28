import fs from "node:fs";
import path from "node:path";
import type { Locale } from "@era/i18n-common";

const TERMS_FILE_BY_LOCALE: Record<Locale, string> = {
  az: "terms-az.md",
  ru: "terms-ru.md",
  en: "terms-en.md",
};

const legalContentDir = path.join(process.cwd(), "content", "legal");

/** Server-only: load approved terms markdown for a public-site locale. */
export function loadTermsMarkdown(locale: Locale): string {
  const fileName = TERMS_FILE_BY_LOCALE[locale];
  const filePath = path.join(legalContentDir, fileName);
  return fs.readFileSync(filePath, "utf8");
}