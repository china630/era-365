import { z } from "zod";
import type { AiGuardrailsConfigResolved, GuardMode } from "../types";

const discountLevelSchema = z.object({
  maxDiscountPct: z.number().min(0).max(100),
  approverRole: z.string().nullable(),
});

export const aiGuardrailsConfigSchema = z.object({
  mode: z.enum(["off", "shadow", "enforce"]).default("shadow"),
  policyVersion: z.string().default("2026-12-26"),
  pii: z
    .object({
      profile: z
        .array(z.string())
        .default([
          "secrets",
          "cards",
          "fin",
          "passport",
          "voen",
          "iban",
          "phone",
          "email",
          "presidio_names",
        ]),
      presidioEnabled: z.boolean().default(true),
    })
    .default({}),
  injection: z
    .object({
      blockThreshold: z.number().min(0).max(1).default(0.75),
      classifierEnabled: z.boolean().default(true),
    })
    .default({}),
  routing: z
    .object({
      sendMode: z.record(z.enum(["draft_only", "auto_send"])).default({}),
      matrixOverrides: z
        .record(
          z.object({
            requiresHuman: z.boolean().optional(),
            draftOnly: z.boolean().optional(),
            agentMayReply: z.boolean().optional(),
          }),
        )
        .default({}),
    })
    .default({}),
  actions: z
    .object({
      allowlist: z.array(z.string()).default([]),
      discountPolicy: z
        .object({
          levels: z.array(discountLevelSchema).default([]),
        })
        .default({ levels: [] }),
      maxActionsPerConversation: z.number().int().positive().default(50),
      maxActionsPerHour: z.number().int().positive().default(200),
      maxAmountChangePerAction: z.number().positive().default(1_000_000),
    })
    .default({}),
  output: z
    .object({
      priceTolerancePct: z.number().min(0).max(100).default(1),
      llmJudgeEnabled: z.boolean().default(true),
    })
    .default({}),
  heavyLayers: z
    .object({
      timeoutMs: z.number().int().positive().default(300),
      retryBudgetMs: z.number().int().positive().default(700),
    })
    .default({}),
});

export type AiGuardrailsConfigInput = z.input<typeof aiGuardrailsConfigSchema>;

export function parseGuardrailsConfig(
  input: AiGuardrailsConfigInput | undefined,
): AiGuardrailsConfigResolved {
  const parsed = aiGuardrailsConfigSchema.parse(input ?? {});
  return parsed as AiGuardrailsConfigResolved;
}

export function safeParseGuardrailsConfig(
  input: unknown,
): { success: true; data: AiGuardrailsConfigResolved } | { success: false } {
  const parsed = aiGuardrailsConfigSchema.safeParse(input ?? {});
  if (!parsed.success) return { success: false };
  return { success: true, data: parsed.data as AiGuardrailsConfigResolved };
}

export function defaultGuardrailsConfig(
  overrides?: Partial<AiGuardrailsConfigInput>,
): AiGuardrailsConfigResolved {
  return parseGuardrailsConfig(overrides);
}

export function isEnforcing(mode: GuardMode): boolean {
  return mode === "enforce";
}

export function isShadow(mode: GuardMode): boolean {
  return mode === "shadow";
}