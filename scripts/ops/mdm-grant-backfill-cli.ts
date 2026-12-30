import type { BootManagedSecretsOptions } from "../../packages/satellite-kit/src/secrets/store";
import { initMdmBackfillRuntime } from "./mdm-grant-backfill-lib";

/** Backfill-only: default boot sleep unrefs and lets the process exit 0 on failed boot. */
export type BackfillProcessGuard = { release(): void };

export function beginBackfillProcessGuard(): BackfillProcessGuard {
  process.exitCode = 1;
  const timer = setInterval(() => {}, 120_000);
  return {
    release() {
      clearInterval(timer);
    },
  };
}

export function backfillBootOptions(): BootManagedSecretsOptions {
  return {
    deadlineMs: 75_000,
    intervalMs: 2_000,
    sleep: (ms) =>
      new Promise((resolveSleep) => {
        setTimeout(resolveSleep, ms);
      }),
  };
}

export async function runManagedSecretsProbe(): Promise<void> {
  const guard = beginBackfillProcessGuard();
  try {
    await initMdmBackfillRuntime(backfillBootOptions());
    process.exitCode = 0;
    console.log("probe_ok managed_secrets=1");
  } finally {
    guard.release();
  }
}