/** Shared Jest defaults for the ERA monorepo.
 * maxWorkers defaults to 2 (cloud agents, CI). Local PCs can raise it with
 * ERA_MAX_WORKERS (1..8), e.g. ERA_MAX_WORKERS=5 on an 8-thread machine.
 */
const fromEnv = Number.parseInt(process.env.ERA_MAX_WORKERS ?? "", 10);
module.exports = {
  maxWorkers: Number.isFinite(fromEnv) && fromEnv >= 1 ? Math.min(fromEnv, 8) : 2,
};
