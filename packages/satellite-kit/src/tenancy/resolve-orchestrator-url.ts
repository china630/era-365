import { getRuntimeConfigMemory } from "./runtime-config-memory";
import { preferInClusterOrchestratorUrl } from "./compose-hostname";
import { isFolkloreS2sToken } from "./folklore-s2s-token";
import { getInstallSatelliteEventToken } from "./install-s2s-env";
import { isProductionNodeEnv } from "./organization-id-guard";
import { getSecret } from "../secrets/read";

/**
 * Managed snapshot via getSecret (no envelope, no pg). Production does not
 * read the catalog name back from process.env. Empty when the row is absent.
 */
export function readManagedEnvSecret(name: string): string {
  try {
    return getSecret(name).trim();
  } catch {
    return "";
  }
}

export {
  isRunningInsideDocker,
  rewriteComposeHostnameForHost,
  preferInClusterOrchestratorUrl,
  isPublicOrchestratorUrl,
} from "./compose-hostname";
export { isFolkloreS2sToken } from "./folklore-s2s-token";

/**
 * Orchestrator / control-plane base URL.
 * Prefer runtime-config (Sync desired state); env is bootstrap / emergency override only.
 */
export function resolveOrchestratorBaseUrl(opts?: {
  /** Default when neither memory nor env is set (local smoke). */
  fallback?: string;
}): string {
  const fromMem = getRuntimeConfigMemory().orchestratorEventUrl?.trim();
  if (fromMem) {
    return preferInClusterOrchestratorUrl(fromMem);
  }

  const fromEnv = (
    process.env.ORCHESTRATOR_EVENT_URL?.trim() ||
    process.env.ORCHESTRATOR_URL?.trim() ||
    process.env.CONTROL_PLANE_URL?.trim() ||
    ""
  );
  if (fromEnv) {
    return preferInClusterOrchestratorUrl(fromEnv);
  }

  const fallback = (opts?.fallback ?? "http://127.0.0.1:4000").replace(/\/$/, "");
  return preferInClusterOrchestratorUrl(fallback);
}

function firstNonFolkloreToken(candidates: Array<string | undefined | null>): string {
  for (const c of candidates) {
    const t = typeof c === "string" ? c.trim() : "";
    if (t && !isFolkloreS2sToken(t)) return t;
  }
  for (const c of candidates) {
    const t = typeof c === "string" ? c.trim() : "";
    if (t) return t;
  }
  return "";
}

function assertProductionToken(name: string, token: string): string {
  if (!token || isFolkloreS2sToken(token)) {
    throw new Error(
      `${name} is required in production and must not be a placeholder`,
    );
  }
  return token;
}

/**
 * Event token only. Production does not borrow ORCHESTRATOR_INTERNAL or
 * CONTROL_PLANE — those are separate rotated secrets.
 * Outside production, the older aliases remain so local smoke still starts.
 */
export function resolveSatelliteEventServiceToken(): string {
  const memory = getRuntimeConfigMemory().satelliteEventServiceToken;
  const install = getInstallSatelliteEventToken();
  const own = readManagedEnvSecret("SATELLITE_EVENT_SERVICE_TOKEN");
  if (isProductionNodeEnv()) {
    return assertProductionToken(
      "SATELLITE_EVENT_SERVICE_TOKEN",
      firstNonFolkloreToken([memory, install, own]),
    );
  }
  return firstNonFolkloreToken([
    memory,
    install,
    own,
    readManagedEnvSecret("ORCHESTRATOR_INTERNAL_SERVICE_TOKEN"),
    readManagedEnvSecret("CONTROL_PLANE_SERVICE_TOKEN"),
  ]);
}

/**
 * MDM internal calls. Production accepts only MDM_INTERNAL_SERVICE_TOKEN.
 * Dev may still chain the older control-plane aliases.
 */
export function resolveMdmInternalServiceToken(): string {
  const own = readManagedEnvSecret("MDM_INTERNAL_SERVICE_TOKEN");
  if (isProductionNodeEnv()) {
    return assertProductionToken("MDM_INTERNAL_SERVICE_TOKEN", own);
  }
  if (own && !isFolkloreS2sToken(own)) return own;
  return (
    readManagedEnvSecret("ORCHESTRATOR_INTERNAL_SERVICE_TOKEN") ||
    readManagedEnvSecret("CONTROL_PLANE_SERVICE_TOKEN").trim() ||
    resolveSatelliteEventServiceToken() ||
    own
  );
}

/**
 * Bearer for CP internal snapshot / platform S2S.
 * Prefer a non-folklore secret so a compose-default internal token
 * cannot hide `SATELLITE_EVENT_SERVICE_TOKEN` from droplet `.env`.
 */
export function resolveControlPlaneBearerToken(explicit?: string): string {
  if (isProductionNodeEnv()) {
    const token = (explicit ?? readManagedEnvSecret("CONTROL_PLANE_SERVICE_TOKEN")).trim();
    return assertProductionToken("CONTROL_PLANE_SERVICE_TOKEN", token);
  }
  return firstNonFolkloreToken([
    explicit,
    readManagedEnvSecret("CONTROL_PLANE_SERVICE_TOKEN"),
    readManagedEnvSecret("ORCHESTRATOR_INTERNAL_SERVICE_TOKEN"),
    resolveSatelliteEventServiceToken(),
  ]);
}
