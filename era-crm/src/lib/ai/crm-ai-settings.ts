import { prisma } from "@/lib/prisma";
import {
  commercialPolicyToDiscountLevels,
  readCommercialPolicy,
  type CrmCommercialPolicy,
} from "./crm-commercial-policy";

export type CrmAiOrgSettings = {
  commercialPolicy: CrmCommercialPolicy;
  aiGuardrailsPatch: unknown;
  llmAssistEnabled: boolean;
};

function readAiGuardrailsPatch(rawJson?: string | null): unknown {
  if (!rawJson?.trim()) return {};
  try {
    return JSON.parse(rawJson) as unknown;
  } catch {
    return {};
  }
}

export function parseLlmAssistEnabled(patch: unknown): boolean {
  if (typeof patch !== "object" || patch === null) return true;
  const enabled = (patch as { llmAssistEnabled?: unknown }).llmAssistEnabled;
  if (enabled === false) return false;
  if (enabled === true) return true;
  return true;
}

export async function loadCrmAiOrgSettings(
  organizationId: string,
): Promise<CrmAiOrgSettings> {
  const row = await prisma.crmOrgSettings.findUnique({
    where: { organizationId },
  });
  const commercialPolicy = readCommercialPolicy(row?.commercialPolicyJson);
  const aiGuardrailsPatch = readAiGuardrailsPatch(row?.aiGuardrailsJson);
  return {
    commercialPolicy,
    aiGuardrailsPatch,
    llmAssistEnabled: parseLlmAssistEnabled(aiGuardrailsPatch),
  };
}

export async function saveCrmAiOrgSettings(
  organizationId: string,
  input: {
    commercialPolicy?: Partial<CrmCommercialPolicy>;
    aiGuardrailsPatch?: Record<string, unknown>;
  },
): Promise<CrmAiOrgSettings> {
  const current = await loadCrmAiOrgSettings(organizationId);
  const nextPolicy = input.commercialPolicy
    ? readCommercialPolicy(
        JSON.stringify({
          ...current.commercialPolicy,
          ...input.commercialPolicy,
        }),
      )
    : current.commercialPolicy;
  const mergedPatch = {
    ...(typeof current.aiGuardrailsPatch === "object" && current.aiGuardrailsPatch !== null
      ? (current.aiGuardrailsPatch as Record<string, unknown>)
      : {}),
    ...(input.aiGuardrailsPatch ?? {}),
  };
  await prisma.crmOrgSettings.upsert({
    where: { organizationId },
    create: {
      organizationId,
      commercialPolicyJson: JSON.stringify(nextPolicy),
      aiGuardrailsJson: JSON.stringify(mergedPatch),
    },
    update: {
      commercialPolicyJson: JSON.stringify(nextPolicy),
      aiGuardrailsJson: JSON.stringify(mergedPatch),
    },
  });
  return loadCrmAiOrgSettings(organizationId);
}

export function applyCommercialPolicyToGuardrailsActions(
  commercialPolicy: CrmCommercialPolicy,
  actionsPatch: Record<string, unknown> | undefined,
): Record<string, unknown> {
  const levels = commercialPolicyToDiscountLevels(commercialPolicy);
  const base = actionsPatch ?? {};
  const discountPolicy =
    typeof base.discountPolicy === "object" && base.discountPolicy !== null
      ? { ...(base.discountPolicy as object), levels }
      : { levels };
  return { ...base, discountPolicy };
}