/**
 * Optional CI/CD pause list (empty = no apps paused).
 * When populated, listed apps are still committed by era-git-ship but skipped in
 * local ship:prepush scoped tests, CI (green stub), GHCR, and droplet deploy.
 * Keep empty so шип + пуш builds and deploys the full matrix as before.
 */
export const CI_CD_PAUSED_DIRS = [];

export const CI_CD_PAUSED_SERVICES = [];

const PAUSED_DIRS = new Set(CI_CD_PAUSED_DIRS);
const PAUSED_SERVICES = new Set(CI_CD_PAUSED_SERVICES);

export function isCiCdPausedDir(dir) {
  return PAUSED_DIRS.has(dir);
}

export function isCiCdPausedService(service) {
  return PAUSED_SERVICES.has(service);
}

export function isCiCdPausedJob(jobKey) {
  return PAUSED_DIRS.has(jobKey);
}
