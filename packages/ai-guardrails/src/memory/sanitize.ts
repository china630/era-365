import type { AiGuardrailsConfigResolved, GuardContext, PresidioClient } from "../types";
import { frameMemoryFragment } from "../external/framing";
import { maskTextForModel } from "../input/model-mask";

export async function sanitizeForMemory(
  ctx: GuardContext,
  text: string,
  config: AiGuardrailsConfigResolved,
  presidio?: PresidioClient,
): Promise<string> {
  const masked = await maskTextForModel(text, config, ctx, presidio);
  return frameMemoryFragment(masked.text);
}