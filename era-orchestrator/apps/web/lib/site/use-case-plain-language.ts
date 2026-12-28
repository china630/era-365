/** Light jargon cleanup for public use-case cards (SKU/MDM/ADR → business wording). */
export function plainLanguageUseCaseText(text: string, locale: string): string {
  const replacements: Array<[RegExp, Record<string, string>]> = [
    [
      /\bSKU\b/gi,
      {
        az: "məhsul kodu",
        ru: "код позиции",
        en: "product code",
      },
    ],
    [
      /\bMDM\b/g,
      {
        az: "mərkəzi şəxs və kontragent reyestri",
        ru: "единый реестр персон и контрагентов",
        en: "central person & counterparty registry",
      },
    ],
    [
      /\bADR\b/g,
      {
        az: "texniki qərar",
        ru: "архитектурное решение",
        en: "architecture decision",
      },
    ],
    [
      /\bSSOT\b/g,
      {
        az: "tək məlumat mənbəyi",
        ru: "единый источник данных",
        en: "single source of truth",
      },
    ],
  ];
  let out = text;
  for (const [re, map] of replacements) {
    const word = locale === "ru" ? map.ru : locale === "en" ? map.en : map.az;
    out = out.replace(re, word);
  }
  return out;
}

export function useCaseIndustryFromSlug(slug: string, h1: string): string {
  const s = `${slug} ${h1}`.toLowerCase();
  if (/clinic|med|lab/.test(s)) return "health";
  if (/hotel|sanat|hospitality/.test(s)) return "hospitality";
  if (/retail|shop|wholesale/.test(s)) return "trade";
  if (/finance|bank|ledger|tax/.test(s)) return "finance";
  if (/construct|project/.test(s)) return "construction";
  if (/logistics|fleet|transport/.test(s)) return "transport";
  return "business";
}