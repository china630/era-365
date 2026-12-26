import {
  type AiGuardrailsConfigResolved,
  type GuardMode,
  parseGuardrailsConfig,
  safeParseGuardrailsConfig,
} from "@era/ai-guardrails";

/** Platform-wide defaults; override via `system_config` (Super Admin JSON). */
export const SUPPORT_AI_GUARDRAILS_PLATFORM_KEY = "support.ai_guardrails";

export function supportAiGuardrailsOrgKey(organizationId: string): string {
  return `support.ai_guardrails.org.${organizationId}`;
}

/** Process env override (`shadow` default, `enforce` when explicitly set). */
export function resolveSupportGuardrailsEnvMode(): GuardMode | undefined {
  const raw = process.env.AI_GUARDRAILS_MODE?.trim().toLowerCase();
  if (raw === "off" || raw === "shadow" || raw === "enforce") return raw;
  return undefined;
}

/** Safe support defaults: shadow mode, no heavy services until Presidio/classifier are deployed. */
export function defaultSupportGuardrailsPlatformConfig(): AiGuardrailsConfigResolved {
  return parseGuardrailsConfig({
    mode: resolveSupportGuardrailsEnvMode() ?? "shadow",
    pii: {
      profile: [
        "secrets",
        "cards",
        "fin",
        "passport",
        "voen",
        "iban",
        "phone",
        "email",
        "presidio_names",
      ],
      presidioEnabled: false,
    },
    injection: {
      classifierEnabled: false,
    },
    routing: {
      sendMode: { default: "auto_send" },
    },
    actions: {
      allowlist: ["message_send"],
      discountPolicy: { levels: [] },
    },
    output: {
      llmJudgeEnabled: false,
    },
  });
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function parseGuardMode(value: unknown): GuardMode | undefined {
  if (value === "off" || value === "shadow" || value === "enforce") return value;
  return undefined;
}

function buildMergeInput(
  base: AiGuardrailsConfigResolved,
  patch: Record<string, unknown>,
): unknown {
  return {
    mode: parseGuardMode(patch.mode) ?? base.mode,
    policyVersion:
      typeof patch.policyVersion === "string" ? patch.policyVersion : base.policyVersion,
    pii: isRecord(patch.pii) ? { ...base.pii, ...patch.pii } : base.pii,
    injection: isRecord(patch.injection)
      ? { ...base.injection, ...patch.injection }
      : base.injection,
    routing: isRecord(patch.routing)
      ? {
          sendMode: {
            ...base.routing.sendMode,
            ...(isRecord(patch.routing.sendMode)
              ? (patch.routing.sendMode as Record<string, "draft_only" | "auto_send">)
              : {}),
          },
          matrixOverrides: {
            ...base.routing.matrixOverrides,
            ...(isRecord(patch.routing.matrixOverrides)
              ? (patch.routing.matrixOverrides as AiGuardrailsConfigResolved["routing"]["matrixOverrides"])
              : {}),
          },
        }
      : base.routing,
    actions: isRecord(patch.actions)
      ? {
          ...base.actions,
          ...patch.actions,
          discountPolicy: isRecord(patch.actions.discountPolicy)
            ? {
                levels: Array.isArray(
                  (patch.actions.discountPolicy as { levels?: unknown }).levels,
                )
                  ? ((patch.actions.discountPolicy as { levels: unknown })
                      .levels as AiGuardrailsConfigResolved["actions"]["discountPolicy"]["levels"])
                  : base.actions.discountPolicy.levels,
              }
            : base.actions.discountPolicy,
        }
      : base.actions,
    output: isRecord(patch.output) ? { ...base.output, ...patch.output } : base.output,
    heavyLayers: isRecord(patch.heavyLayers)
      ? { ...base.heavyLayers, ...patch.heavyLayers }
      : base.heavyLayers,
  };
}

/** Returns base unchanged when patch is missing or fails Zod safeParse. */
export function mergeGuardrailsConfig(
  base: AiGuardrailsConfigResolved,
  patch: unknown,
): AiGuardrailsConfigResolved {
  if (!isRecord(patch)) return base;
  const parsed = safeParseGuardrailsConfig(buildMergeInput(base, patch));
  return parsed.success ? parsed.data : base;
}