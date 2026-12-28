import type {
  SatelliteSessionUser,
  SatelliteStaffSessionPayload,
} from "../auth/get-satellite-session";

export type SupportBffStaffLoader = (
  session: SatelliteStaffSessionPayload,
) => Promise<SatelliteSessionUser | null | undefined>;

export type SupportBffBindings = {
  /** Canonical orchestrator satellite key for Gemini overrides and conversation routing. */
  satelliteKey: string;
  loadStaffUser: SupportBffStaffLoader;
};

let bindings: SupportBffBindings | undefined;

export function configureSupportBff(next: SupportBffBindings): void {
  const key = next.satelliteKey?.trim();
  if (!key) throw new Error("support BFF satelliteKey is required");
  bindings = { ...next, satelliteKey: key };
}

export function getSupportBffBindings(): SupportBffBindings {
  if (!bindings?.satelliteKey) {
    throw new Error("support BFF is not configured (call configureSupportBff at server boot)");
  }
  return bindings;
}

/** Express 5 / path-to-regexp 8: unnamed `*` throws; use a named splat. */
export const SUPPORT_BFF_EXPRESS_MOUNT_PATH = "/api/support/*path";