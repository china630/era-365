/**
 * CI/CD pause. Build and deploy are separate.
 *
 * CI_CD_PAUSED_DIRS — Jest/lint/typecheck jobs for these apps stay green
 * stubs. `ci-full` does not override. Local prepush skips the same dirs.
 *
 * CI_CD_BUILD_PAUSED_SERVICES — GHCR images that must not be built or pushed.
 * Empty on purpose: the six deploy-paused apps are still built and pushed to
 * ghcr.io/<owner>/<repo>/<service> with the same tag scheme as the other
 * services ( `<ref>-<shortsha>`, `<shortsha>`, and floating `dev` / `master` ).
 * That replaces the old ghcr.io/china630/era-ecosystem/<service>:dev images
 * as the build source of truth without pulling them onto the droplet.
 *
 * CI_CD_DEPLOY_PAUSED_SERVICES — compose services that must not be pulled or
 * recreated. They keep running whatever image is already on the host until
 * this list drops them.
 *
 * CI_CD_PAUSED_SERVICES is the deploy-pause list (older name). Image planning
 * must use isCiCdBuildPausedService, not isCiCdPausedService.
 */
export const CI_CD_PAUSED_DIRS = [
  "era-logistics",
  "era-construction",
  "era-auto-service",
  "era-wholesale",
  "era-bank",
  "era-bank-dbo",
];

/** GHCR services skipped at image build. Empty: deploy-paused apps still publish. */
export const CI_CD_BUILD_PAUSED_SERVICES = [];

/** Compose services omitted from droplet pull/recreate. */
export const CI_CD_DEPLOY_PAUSED_SERVICES = [
  "logistics",
  "construction",
  "auto-service",
  "wholesale",
  "bank",
  "bank-dbo",
];

/** @deprecated Deploy pause. Do not use this to filter image builds. */
export const CI_CD_PAUSED_SERVICES = CI_CD_DEPLOY_PAUSED_SERVICES;

const PAUSED_DIRS = new Set(CI_CD_PAUSED_DIRS);
const BUILD_PAUSED = new Set(CI_CD_BUILD_PAUSED_SERVICES);
const DEPLOY_PAUSED = new Set(CI_CD_DEPLOY_PAUSED_SERVICES);

export function isCiCdPausedDir(dir) {
  return PAUSED_DIRS.has(dir);
}

export function isCiCdBuildPausedService(service) {
  return BUILD_PAUSED.has(service);
}

export function isCiCdDeployPausedService(service) {
  return DEPLOY_PAUSED.has(service);
}

/** Deploy pause. Image builds use isCiCdBuildPausedService. */
export function isCiCdPausedService(service) {
  return isCiCdDeployPausedService(service);
}

export function isCiCdPausedJob(jobKey) {
  return PAUSED_DIRS.has(jobKey);
}
