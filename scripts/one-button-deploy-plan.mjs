/**
 * Pure planning for one-button deploy.
 * The shell in scripts/one-button-deploy.sh is what runs on the droplet.
 * Catalog changes belong in both files: only services listed here may deploy.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/** Inclusive start, exclusive end: 02:00–02:45 Asia/Baku (secret rotation). */
export const ROTATION_START_MINUTES = 2 * 60;
export const ROTATION_END_MINUTES = 2 * 60 + 45;

export const ENABLED_SERVICES = {
  clinic: {
    composeService: "clinic",
    container: "era-clinic",
    port: 3203,
    healthPath: "/api/health",
    database: "era_clinic",
    databaseEnv: "CLINIC_DB",
    healthTimeoutSec: 180,
  },
};

const DEV_SHA_TAG = /^dev-[0-9a-f]{7}$/;
const IMAGE_TAG = /^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$/;

export function assertImageTag(tag) {
  const value = String(tag ?? "").trim();
  if (!IMAGE_TAG.test(value)) {
    throw new Error(`refusing image tag: ${JSON.stringify(value)}`);
  }
  return value;
}

export function isDryRun(value) {
  return String(value ?? "").trim().toLowerCase() === "true";
}

export function isSecretRotationWindow(hhmm) {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(hhmm ?? "").trim());
  if (!match) {
    throw new Error(`expected HH:MM, got ${JSON.stringify(hhmm)}`);
  }
  const minutes = Number(match[1]) * 60 + Number(match[2]);
  return minutes >= ROTATION_START_MINUTES && minutes < ROTATION_END_MINUTES;
}

export function resolveService(name) {
  const key = String(name ?? "").trim();
  const row = ENABLED_SERVICES[key];
  if (!row) {
    const enabled = Object.keys(ENABLED_SERVICES).join(", ") || "(none)";
    const error = new Error(
      `service ${JSON.stringify(key || "(empty)")} is not enabled for one-button deploy (enabled: ${enabled})`,
    );
    error.code = "SERVICE_DISABLED";
    throw error;
  }
  return { name: key, ...row };
}

export function repositoryName(repository) {
  const value = String(repository ?? "");
  const slash = value.lastIndexOf("/");
  return slash === -1 ? value : value.slice(slash + 1);
}

export function imageReference({ owner, repository, service, tag }) {
  const safeTag = assertImageTag(tag);
  const safeService = resolveService(service).composeService;
  const safeOwner = String(owner ?? "")
    .trim()
    .toLowerCase();
  const name = repositoryName(repository).trim();
  if (!/^[a-z0-9][a-z0-9-]{0,38}$/.test(safeOwner)) {
    throw new Error("refusing image owner");
  }
  if (!/^[A-Za-z0-9_.-]{1,128}$/.test(name)) {
    throw new Error("refusing image repository");
  }
  return `ghcr.io/${safeOwner}/${name}/${safeService}:${safeTag}`;
}

export function shortSha(sha) {
  const value = String(sha ?? "").trim();
  if (!/^[0-9a-f]{7,40}$/.test(value)) {
    throw new Error("refusing to build an image tag from an invalid sha");
  }
  return value.slice(0, 7);
}

function versionTags(version) {
  if (Array.isArray(version?.metadata?.container?.tags)) {
    return version.metadata.container.tags;
  }
  if (Array.isArray(version?.tags)) return version.tags;
  return [];
}

/** Newest GHCR version that carries a dev-<7 hex> tag. */
export function latestDevShaTag(versions) {
  const found = [];
  for (const version of versions || []) {
    const created = String(version?.created_at ?? "");
    for (const tag of versionTags(version)) {
      if (DEV_SHA_TAG.test(tag)) found.push({ tag, created });
    }
  }
  found.sort((a, b) => {
    if (a.created === b.created) return a.tag < b.tag ? 1 : a.tag > b.tag ? -1 : 0;
    return a.created < b.created ? 1 : -1;
  });
  return found[0]?.tag ?? "";
}

export function tagPresent(versions, tag) {
  const wanted = assertImageTag(tag);
  for (const version of versions || []) {
    if (versionTags(version).includes(wanted)) return true;
  }
  return false;
}

/**
 * workflow_dispatch with an empty tag → latest dev-<sha> already in GHCR.
 * push to master → master-<short sha> of that commit (image may still be building).
 */
export function selectImageTag({ explicit, eventName, refName, sha, versions }) {
  const typed = String(explicit ?? "").trim();
  if (typed) return assertImageTag(typed);
  if (eventName === "push" && refName === "master") {
    return assertImageTag(`master-${shortSha(sha)}`);
  }
  const latest = latestDevShaTag(versions);
  if (!latest) {
    throw new Error("no dev-<sha> tag for this service in GHCR; pass image_tag");
  }
  return latest;
}

export function bakuNowHHMM(env = process.env) {
  if (isDryRun(env.DRY_RUN) && env.ONE_BUTTON_NOW_HHMM) {
    return String(env.ONE_BUTTON_NOW_HHMM).trim();
  }
  const zone = ["Asia", "Baku"].join("/");
  const result = spawnSync("date", ["+%H:%M"], {
    encoding: "utf8",
    env: { ...env, TZ: zone },
  });
  if (result.status !== 0) {
    throw new Error("could not read Asia/Baku clock");
  }
  return String(result.stdout ?? "").trim();
}

function ghApi(pathname) {
  const result = spawnSync("gh", ["api", pathname], {
    encoding: "utf8",
    env: process.env,
    timeout: 60_000,
  });
  return result;
}

export function fetchPackageVersions({ owner, repository, service }) {
  resolveService(service);
  const safeOwner = String(owner ?? "")
    .trim()
    .toLowerCase();
  const name = repositoryName(repository).trim();
  const pkg = encodeURIComponent(`${name}/${service}`);
  const paths = [
    `/users/${safeOwner}/packages/container/${pkg}/versions?per_page=100`,
    `/orgs/${safeOwner}/packages/container/${pkg}/versions?per_page=100`,
  ];
  let lastStatus = 1;
  for (const pathname of paths) {
    const result = ghApi(pathname);
    lastStatus = result.status ?? 1;
    if (result.status === 0 && result.stdout) {
      const parsed = JSON.parse(result.stdout);
      if (!Array.isArray(parsed)) {
        throw new Error("GHCR versions response was not a list");
      }
      return parsed;
    }
  }
  throw new Error(`GHCR version list failed (exit ${lastStatus})`);
}

function writeOutput(lines) {
  const text = `${lines.join("\n")}\n`;
  if (process.env.GITHUB_OUTPUT) {
    fs.appendFileSync(process.env.GITHUB_OUTPUT, text);
  }
  process.stdout.write(text);
}

function main(argv) {
  const command = argv[2];
  const serviceName = process.env.INPUT_SERVICE || "clinic";
  const service = resolveService(serviceName);
  if (command === "guard-window") {
    const hhmm = bakuNowHHMM();
    if (isSecretRotationWindow(hhmm)) {
      const action = process.env.ONE_BUTTON_ACTION === "restore" ? "restore" : "deploy";
      console.error(
        `refusing ${action} at ${hhmm} Asia/Baku (secret rotation 02:00–02:45)`,
      );
      process.exit(3);
    }
    console.log(`rotation-window=clear (${hhmm} Asia/Baku)`);
    return;
  }
  if (command === "resolve") {
    const explicit = String(process.env.INPUT_TAG ?? "").trim();
    const eventName = process.env.EVENT_NAME || "";
    const refName = process.env.REF_NAME || "";
    const needsList = !explicit && !(eventName === "push" && refName === "master");
    const versions = needsList
      ? fetchPackageVersions({
          owner: process.env.GITHUB_REPOSITORY_OWNER,
          repository: process.env.GITHUB_REPOSITORY,
          service: service.name,
        })
      : [];
    const tag = selectImageTag({
      explicit,
      eventName,
      refName,
      sha: process.env.GITHUB_SHA,
      versions,
    });
    const image = imageReference({
      owner: process.env.GITHUB_REPOSITORY_OWNER,
      repository: process.env.GITHUB_REPOSITORY,
      service: service.name,
      tag,
    });
    const present = needsList && tagPresent(versions, tag) ? "true" : "false";
    writeOutput([
      `service=${service.name}`,
      `tag=${tag}`,
      `image=${image}`,
      `present=${present}`,
      `dry_run=${isDryRun(process.env.INPUT_DRY_RUN) ? "true" : "false"}`,
    ]);
    return;
  }
  if (command === "wait-tag") {
    const tag = assertImageTag(process.env.IMAGE_TAG);
    const dryRun = isDryRun(process.env.INPUT_DRY_RUN);
    const eventName = process.env.EVENT_NAME || "";
    const maxSec = dryRun ? 0 : eventName === "push" ? 25 * 60 : 3 * 60;
    const started = Date.now();
    let present = false;
    for (;;) {
      try {
        const versions = fetchPackageVersions({
          owner: process.env.GITHUB_REPOSITORY_OWNER,
          repository: process.env.GITHUB_REPOSITORY,
          service: service.name,
        });
        present = tagPresent(versions, tag);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        console.error(message);
        present = false;
      }
      if (present || dryRun || Date.now() - started >= maxSec * 1000) break;
      console.log(`waiting for ${tag} in GHCR`);
      spawnSync("sleep", ["30"]);
    }
    if (!present && !dryRun) {
      console.error(`image tag ${tag} was not in GHCR before the wait ended`);
      process.exit(4);
    }
    writeOutput([`present=${present ? "true" : "false"}`, `tag=${tag}`]);
    return;
  }
  console.error("usage: one-button-deploy-plan.mjs guard-window|resolve|wait-tag");
  process.exit(2);
}

const isDirect =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirect) {
  try {
    main(process.argv);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
