import type { AiGuardrailsConfigResolved, GuardContext, PresidioClient } from "../types";
import { maskPii } from "../input/pii-detectors";
import { frameMemoryFragment } from "../external/framing";

export async function sanitizeForMemory(
  _ctx: GuardContext,
  text: string,
  config: AiGuardrailsConfigResolved,
  presidio?: PresidioClient,
): Promise<string> {
  let redacted = maskPii(text, config.pii.profile, "model").text;
  if (config.pii.presidioEnabled && presidio) {
    try {
      const entities = await presidio.analyze(redacted, "en");
      if (entities.length) {
        redacted = maskPii(redacted, config.pii.profile, "model").text;
      }
    } catch {
      /* fail closed handled by caller when writing memory */
    }
  }
  return frameMemoryFragment(redacted);
}