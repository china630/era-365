import type {
  AiGuardrailsConfigResolved,
  GuardContext,
  PiiPlaceholderMap,
  PresidioClient,
} from "../types";
import { callHeavyLayer } from "../resilience/heavy-layer";
import { maskPii } from "./pii-detectors";
import { maskPresidioEntities } from "./presidio-client";

export type ModelMaskResult = {
  text: string;
  map: PiiPlaceholderMap;
  degraded: boolean;
  presidioApplied: boolean;
};

function extendPlaceholderMap(base: PiiPlaceholderMap): {
  map: PiiPlaceholderMap;
  maskEntity: (entityType: string, raw: string) => string;
} {
  const store = new Map<string, { kind: string; value: string }>();
  const counters: Record<string, number> = {};
  for (const { placeholder, kind } of base.entries()) {
    const value = base.resolve(placeholder);
    if (value) store.set(placeholder, { kind, value });
    const m = /\[PII:([^:]+):(\d+)\]/.exec(placeholder);
    if (m) {
      counters[m[1]] = Math.max(counters[m[1]] ?? 0, Number(m[2]));
    }
  }
  const maskEntity = (entityType: string, raw: string): string => {
    const kind = entityType.toUpperCase();
    counters[kind] = (counters[kind] ?? 0) + 1;
    const placeholder = `[PII:${kind}:${counters[kind]}]`;
    store.set(placeholder, { kind, value: raw });
    return placeholder;
  };
  const map: PiiPlaceholderMap = {
    resolve: (p) => store.get(p)?.value,
    entries: () => [...store.entries()].map(([placeholder, v]) => ({ placeholder, kind: v.kind })),
  };
  return { map, maskEntity };
}

/** Full regex + optional Presidio mask for model-bound text (ADR §8.4, §8.4.9). */
export async function maskTextForModel(
  rawText: string,
  config: AiGuardrailsConfigResolved,
  ctx: GuardContext,
  presidio?: PresidioClient,
): Promise<ModelMaskResult> {
  const regexMasked = maskPii(rawText, config.pii.profile, "model");
  let text = regexMasked.text;
  let map = regexMasked.map;
  let degraded = false;
  let presidioApplied = false;

  if (!config.pii.presidioEnabled || !presidio) {
    return { text, map, degraded, presidioApplied };
  }

  const outcome = await callHeavyLayer(
    () => presidio.analyze(text, ctx.locale),
    {
      timeoutMs: config.heavyLayers.timeoutMs,
      retryBudgetMs: config.heavyLayers.retryBudgetMs,
    },
  );
  if (!outcome.ok) {
    return { text, map, degraded: true, presidioApplied: false };
  }
  if (outcome.value.length > 0) {
    const extended = extendPlaceholderMap(map);
    text = maskPresidioEntities(text, outcome.value, extended.maskEntity);
    map = extended.map;
    presidioApplied = true;
  }
  return { text, map, degraded, presidioApplied };
}