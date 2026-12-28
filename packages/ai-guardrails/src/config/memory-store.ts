import type { AiGuardrailsConfigInput } from "./schema";
import { defaultGuardrailsConfig } from "./schema";
import type { AiGuardrailsConfigResolved, GuardConfigStore } from "../types";

export function createInMemoryConfigStore(
  seed?: Partial<AiGuardrailsConfigInput>,
): GuardConfigStore {
  const base = defaultGuardrailsConfig(seed);
  const perOrg = new Map<string, AiGuardrailsConfigResolved>();

  return {
    async getConfig(organizationId: string | null): Promise<AiGuardrailsConfigResolved> {
      if (!organizationId) return base;
      return perOrg.get(organizationId) ?? base;
    },
  };
}