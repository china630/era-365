const BIDI_OVERRIDE = /[\u202A-\u202E\u2066-\u2069]/g;
const ZERO_WIDTH = /[\u200B-\u200D\uFEFF]/g;

/** Unicode NFKC, strip bidi overrides and zero-width chars, collapse whitespace. */
export function normalizeInputText(input: string): string {
  let text = input.normalize("NFKC");
  text = text.replace(BIDI_OVERRIDE, "").replace(ZERO_WIDTH, "");
  text = text.replace(/\s+/g, " ").trim();
  return text;
}

/** Best-effort decode of embedded base64 / hex blobs for inspection only. */
export function expandEncodingsForScan(input: string): string {
  const parts = [input];
  const b64 = /\b[A-Za-z0-9+/]{20,}={0,2}\b/g;
  for (const match of input.matchAll(b64)) {
    try {
      const decoded = Buffer.from(match[0], "base64").toString("utf8");
      if (decoded.length >= 8 && /^[\x20-\x7E\u0400-\u04FF\u00C0-\u024F]+$/.test(decoded)) {
        parts.push(decoded);
      }
    } catch {
      /* ignore */
    }
  }
  const hex = /\b[0-9a-fA-F]{32,}\b/g;
  for (const match of input.matchAll(hex)) {
    try {
      const decoded = Buffer.from(match[0], "hex").toString("utf8");
      if (decoded.length >= 8) parts.push(decoded);
    } catch {
      /* ignore */
    }
  }
  return parts.join("\n");
}