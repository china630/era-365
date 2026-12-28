import {
  type AiGuardrailsConfigResolved,
  type GuardMode,
  parseGuardrailsConfig,
  safeParseGuardrailsConfig,
} from "@era/ai-guardrails";
import { commercialPolicyToDiscountLevels } from "./crm-commercial-policy";
import {
  applyCommercialPolicyToGuardrailsActions,
  type CrmAiOrgSettings,
} from "./crm-ai-settings";

/** Process env override (`enforce` default for CRM; set `shadow`/`off` to relax). */
export function resolveCrmGuardrailsEnvMode(): GuardMode | undefined {
  const raw = process.env.AI_GUARDRAILS_MODE?.trim().toLowerCase();
  if (raw === "off" || raw === "shadow" || raw === "enforce") return raw;
  const crmRaw = process.env.CRM_AI_GUARDRAILS_MODE?.trim().toLowerCase();
  if (crmRaw === "off" || crmRaw === "shadow" || crmRaw === "enforce") return crmRaw;
  return undefined;
}

export function defaultCrmGuardrailsConfig(
  commercialPolicy?: CrmAiOrgSettings["commercialPolicy"],
): AiGuardrailsConfigResolved {
  const discountLevels = commercialPolicy
    ? commercialPolicyToDiscountLevels(commercialPolicy)
    : [];
  return parseGuardrailsConfig({
    mode: resolveCrmGuardrailsEnvMode() ?? "enforce",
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
      sendMode: { default: "draft_only" },
    },
    actions: {
      allowlist: [
        "message_send",
        "create_quote_draft",
        "handoff_to_human",
        "memory_write",
      ],
      discountPolicy: { levels: discountLevels },
      maxActionsPerConversation: 40,
      maxActionsPerHour: 120,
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

export function mergeGuardrailsConfig(
  base: AiGuardrailsConfigResolved,
  patch: unknown,
): AiGuardrailsConfigResolved {
  if (!isRecord(patch)) return base;
  const parsed = safeParseGuardrailsConfig(buildMergeInput(base, patch));
  return parsed.success ? parsed.data : base;
}

export function resolveCrmGuardrailsConfig(org: CrmAiOrgSettings): AiGuardrailsConfigResolved {
  const base = defaultCrmGuardrailsConfig(org.commercialPolicy);
  const patch = isRecord(org.aiGuardrailsPatch) ? org.aiGuardrailsPatch : {};
  const withCommercial = {
    ...patch,
    actions: applyCommercialPolicyToGuardrailsActions(
      org.commercialPolicy,
      isRecord(patch.actions) ? (patch.actions as Record<string, unknown>) : undefined,
    ),
  };
  return mergeGuardrailsConfig(base, withCommercial);
}