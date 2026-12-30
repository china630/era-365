import type { UnsentChoice } from "@/lib/new-mode/unsent-prompt";

/** After unsent prompt: cancel blocks leave; failed send blocks leave; skip allows leave. */
export async function proceedAfterUnsentChoice(
  choice: UnsentChoice,
  fireUnsent: () => Promise<boolean>,
): Promise<boolean> {
  if (choice === "cancel") return false;
  if (choice === "send") return fireUnsent();
  return true;
}