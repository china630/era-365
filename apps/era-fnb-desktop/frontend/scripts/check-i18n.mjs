import { readFileSync } from "node:fs";

const text = readFileSync(new URL("../src/i18n/index.ts", import.meta.url), "utf8");

function keys(name) {
  const chunk = text.split(`export const ${name}`)[1]?.split("export const ")[0] ?? "";
  return [...chunk.matchAll(/"([^"]+)":/g)].map((match) => match[1]).sort();
}

const az = keys("az");
const ru = keys("ru");
const en = keys("en");
const same = JSON.stringify(az) === JSON.stringify(ru) && JSON.stringify(az) === JSON.stringify(en);
if (!same || az.length === 0) {
  console.error("i18n key mismatch", { az: az.length, ru: ru.length, en: en.length });
  process.exit(1);
}
console.log(`i18n ok ${az.length} keys`);
