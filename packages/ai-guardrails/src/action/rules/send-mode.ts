import type { AiGuardrailsConfigResolved, GuardContext } from "../../types";

export function sendModeBlocksAuto(
  config: AiGuardrailsConfigResolved,
  ctx: GuardContext,
  scenario: string,
  actionType: string,
): string | null {
  if (actionType !== "message_send") return null;
  const mode =
    config.routing.sendMode[scenario] ??
    config.routing.sendMode.default ??
    "draft_only";
  if (mode === "draft_only") return "DRAFT_ONLY_SEND_BLOCKED";
  return null;
}