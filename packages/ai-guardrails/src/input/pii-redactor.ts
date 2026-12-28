import type { PiiPlaceholderMap } from "../types";
import type { PiiKind, PiiSpan } from "./pii-detectors";

type InternalMap = Map<string, { kind: string; value: string }>;

export function createPiiMap(_tier: "storage" | "model"): {
  map: PiiPlaceholderMap;
  maskSpan: (kind: PiiKind, raw: string) => string;
} {
  const store: InternalMap = new Map();
  const counters: Record<string, number> = {};

  const maskSpan = (kind: PiiKind, raw: string): string => {
    const key = kind.toLowerCase();
    counters[key] = (counters[key] ?? 0) + 1;
    const placeholder = `[PII:${kind}:${counters[key]}]`;
    store.set(placeholder, { kind, value: raw });
    return placeholder;
  };

  const map: PiiPlaceholderMap = {
    resolve(placeholder: string) {
      return store.get(placeholder)?.value;
    },
    entries() {
      return [...store.entries()].map(([placeholder, v]) => ({
        placeholder,
        kind: v.kind,
      }));
    },
  };

  return { map, maskSpan };
}

export function applyPiiMask(
  text: string,
  spans: PiiSpan[],
  tier: "storage" | "model",
): { text: string; map: PiiPlaceholderMap } {
  const { map, maskSpan } = createPiiMap(tier);
  let out = text;
  let offset = 0;
  for (const span of spans) {
    const placeholder = maskSpan(span.kind, span.raw);
    const start = span.start + offset;
    const end = span.end + offset;
    out = out.slice(0, start) + placeholder + out.slice(end);
    offset += placeholder.length - (span.end - span.start);
  }
  return { text: out, map };
}

/** Restore placeholders for trusted downstream processing (same turn only). */
export function unmaskPlaceholders(text: string, map: PiiPlaceholderMap): string {
  let out = text;
  for (const { placeholder } of map.entries()) {
    const value = map.resolve(placeholder);
    if (value) out = out.split(placeholder).join(value);
  }
  return out;
}