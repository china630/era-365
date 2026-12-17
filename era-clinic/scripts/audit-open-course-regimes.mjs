/**
 * Read-only counts before the new procedure window (spec 2.1.9.3).
 * Prints how many open courses store two regimes of one code, and how many
 * live sessions keep an apply mode with fewer than two zones.
 * Does not write.
 *
 *   node era-clinic/scripts/audit-open-course-regimes.mjs
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const dead = new Set(["CANCELLED", "NO_SHOW", "UNPAID_MISSED", "CLOSED_UNPAID"]);

function regimeKey(row) {
  const sites = row.sites.map((site) => site.siteId).sort().join(",");
  const fields =
    row.physioFields && typeof row.physioFields === "object" && !Array.isArray(row.physioFields)
      ? row.physioFields
      : {};
  const keys = Object.keys(fields).sort();
  const sorted = {};
  for (const key of keys) sorted[key] = fields[key];
  return [row.bodyPart ?? "", row.siteApplyMode ?? "", sites, JSON.stringify(sorted)].join("|");
}

const rows = await prisma.procedureOrder.findMany({
  where: {
    clinicalEpisode: { status: "OPEN" },
    status: { notIn: ["CANCELLED"] },
  },
  select: {
    clinicalEpisodeId: true,
    procedureCode: true,
    bodyPart: true,
    siteApplyMode: true,
    physioFields: true,
    status: true,
    sites: { select: { siteId: true } },
  },
});

const groups = new Map();
let stale = 0;
for (const row of rows) {
  if (!row.clinicalEpisodeId) continue;
  const key = `${row.clinicalEpisodeId}\0${row.procedureCode}`;
  const set = groups.get(key) ?? new Set();
  set.add(regimeKey(row));
  groups.set(key, set);
  if (!dead.has(row.status) && row.sites.length <= 1 && row.siteApplyMode) stale += 1;
}
const episodes = new Set();
for (const [key, set] of groups) {
  if (set.size >= 2) episodes.add(key.split("\0")[0]);
}

console.log(
  JSON.stringify({
    openOrders: rows.length,
    openCoursesWithTwoRegimesOfOneCode: episodes.size,
    liveSessionsWithApplyModeAndUnderTwoSites: stale,
  }),
);
await prisma.$disconnect();
