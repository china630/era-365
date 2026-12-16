/** One instrument code per «Kod təyin et» row. A glued rawName is never saved as one code. */

export type CodeMapSuggestion = {
  deviceCode: string;
  analyteCode: string;
  unitFactor?: number | null;
};

/** Local Mythic hints. A server code map for the same device code wins. */
export const LOCAL_CODE_SUGGESTIONS: Record<string, { analyteCode: string; unitFactor?: number }> = {
  GRA: { analyteCode: "NEUT#" },
  "GRA%": { analyteCode: "NEUT%" },
  MON: { analyteCode: "MXD#" },
  "MON%": { analyteCode: "MXD%" },
  LYM: { analyteCode: "LYMPH#" },
  "LYM%": { analyteCode: "LYMPH%" },
  PCT: { analyteCode: "PLT-PCT" },
  HGB: { analyteCode: "HGB", unitFactor: 10 },
};

export type CodeMapDraft = {
  deviceCode: string;
  analyteCode: string;
  unitFactor: string;
  query: string;
};

export function splitDeviceCodes(raw: string): string[] {
  return raw
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

export function buildCodeMapDrafts(rawName: string, suggestions: CodeMapSuggestion[]): CodeMapDraft[] {
  const codes = splitDeviceCodes(rawName);
  return codes.map((deviceCode) => {
    const fromServer = suggestions.find(
      (row) => row.deviceCode.trim().toUpperCase() === deviceCode.toUpperCase(),
    );
    const local = LOCAL_CODE_SUGGESTIONS[deviceCode.toUpperCase()];
    const analyteCode = fromServer?.analyteCode || local?.analyteCode || "";
    const factor = fromServer?.unitFactor ?? local?.unitFactor;
    return {
      deviceCode,
      analyteCode,
      unitFactor: factor == null ? "" : String(factor),
      query: "",
    };
  });
}

export function filterAnalytes(options: string[], query: string): string[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return options;
  return options.filter((code) => code.toLowerCase().includes(needle));
}
