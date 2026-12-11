/**
 * Pure planning for restoring the clinic database from a one-button dump.
 * The shell in scripts/one-button-restore.sh is what runs on the droplet.
 * Backup names and the .image sidecar keys must match that shell.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { assertImageTag, isDryRun, resolveService } from "./one-button-deploy-plan.mjs";

/** clinic-<stamp>.dump and clinic-pre-restore-<stamp>.dump. No directories. */
export const BACKUP_NAME = /^clinic-[A-Za-z0-9][A-Za-z0-9_.-]{0,120}\.dump$/;

const IMAGE_DIGEST = /^sha256:[0-9a-f]{64}$/;
const IMAGE_REF = /^ghcr\.io\/[A-Za-z0-9_][A-Za-z0-9_./:@-]{0,220}$/;

const SIDECAR_KEYS = new Set(["service", "image_tag", "image_digest", "image_ref"]);

export function assertBackupName(name) {
  const value = String(name ?? "").trim();
  if (!BACKUP_NAME.test(value) || value.includes("..")) {
    throw new Error("refusing backup name");
  }
  return value;
}

export function assertImageDigest(value) {
  const digest = String(value ?? "").trim();
  if (!IMAGE_DIGEST.test(digest)) {
    throw new Error("refusing image digest");
  }
  return digest;
}

export function assertImageRef(value) {
  const ref = String(value ?? "").trim();
  if (!IMAGE_REF.test(ref) || ref.includes("..")) {
    throw new Error("refusing image ref");
  }
  return ref;
}

export function isRollbackImage(value) {
  const flag = String(value ?? "").trim();
  if (flag === "true") return true;
  if (flag === "false" || flag === "") return false;
  throw new Error("rollback_image must be true or false");
}

/**
 * Newest clinic dump. Equal mtimes break toward the lexicographically last name,
 * matching `sort -k1,1n -k3,3` then the last valid row in the restore shell.
 * Names that are not clinic dumps are ignored.
 */
export function selectBackupFile(files, explicit) {
  const rows = [];
  for (const file of files || []) {
    const name = String(file?.name ?? "");
    if (!BACKUP_NAME.test(name) || name.includes("..")) continue;
    const mtime = Number(file?.mtime);
    if (!Number.isFinite(mtime)) continue;
    rows.push({ name, mtime });
  }
  const typed = String(explicit ?? "").trim();
  if (typed) {
    const name = assertBackupName(typed);
    if (!rows.some((row) => row.name === name)) {
      throw new Error(`backup ${name} is not in /var/backups/era/one-button`);
    }
    return name;
  }
  if (rows.length === 0) {
    throw new Error("no clinic dump in /var/backups/era/one-button");
  }
  rows.sort((a, b) => a.mtime - b.mtime || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  return rows[rows.length - 1].name;
}

/** Log lines: name, size, and UTC date. Invalid names are omitted, not printed. Oldest first. */
export function formatBackupList(files) {
  const rows = [];
  for (const file of files || []) {
    const name = String(file?.name ?? "");
    if (!BACKUP_NAME.test(name) || name.includes("..")) continue;
    const size = Number(file?.size);
    const mtime = Number(file?.mtime);
    if (!Number.isFinite(size) || size < 0 || !Number.isFinite(mtime)) continue;
    rows.push({ name, size: Math.trunc(size), mtime: Math.trunc(mtime) });
  }
  rows.sort((a, b) => a.mtime - b.mtime || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  return rows.map((row) => {
    const date = new Date(row.mtime * 1000).toISOString().replace(/\.\d{3}Z$/, "Z");
    return `BACKUP name=${row.name} size=${row.size} date=${date}`;
  });
}

export function formatImageSidecar({ service, imageTag, imageDigest, imageRef }) {
  const svc = resolveService(service).name;
  const tag = imageTag && imageTag !== "none" ? assertImageTag(imageTag) : "none";
  const digest = imageDigest && imageDigest !== "none" ? assertImageDigest(imageDigest) : "none";
  const ref = imageRef && imageRef !== "none" ? assertImageRef(imageRef) : "none";
  return `service=${svc}\nimage_tag=${tag}\nimage_digest=${digest}\nimage_ref=${ref}\n`;
}

export function parseImageSidecar(text) {
  const seen = new Set();
  const parsed = { service: "", imageTag: "", imageDigest: "", imageRef: "" };
  for (const line of String(text ?? "").split(/\n/)) {
    if (!line.trim()) continue;
    const eq = line.indexOf("=");
    if (eq < 1) throw new Error("refusing image sidecar");
    const key = line.slice(0, eq);
    const value = line.slice(eq + 1);
    if (!SIDECAR_KEYS.has(key) || seen.has(key)) {
      throw new Error("refusing image sidecar");
    }
    seen.add(key);
    if (key === "service") {
      if (value !== "clinic") throw new Error("refusing image sidecar");
      parsed.service = value;
    } else if (key === "image_tag") {
      parsed.imageTag = value === "none" || value === "" ? "" : assertImageTag(value);
    } else if (key === "image_digest") {
      parsed.imageDigest = value === "none" || value === "" ? "" : assertImageDigest(value);
    } else if (key === "image_ref") {
      parsed.imageRef = value === "none" || value === "" ? "" : assertImageRef(value);
    }
  }
  return parsed;
}

/** Tag required. Digest may be empty when the dump has only a tag. */
export function assertRollbackTarget(sidecarText) {
  const parsed = parseImageSidecar(sidecarText);
  if (!parsed.imageTag) throw new Error("backup has no image tag");
  return parsed;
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
  if (command === "check-inputs") {
    resolveService("clinic");
    const backup = String(process.env.INPUT_BACKUP ?? "").trim();
    let rollback = false;
    try {
      if (backup) assertBackupName(backup);
      rollback = isRollbackImage(process.env.INPUT_ROLLBACK);
    } catch (error) {
      console.error(error instanceof Error ? error.message : String(error));
      process.exit(2);
    }
    writeOutput([
      "service=clinic",
      `backup=${backup}`,
      `rollback_image=${rollback ? "true" : "false"}`,
      `dry_run=${isDryRun(process.env.INPUT_DRY_RUN) ? "true" : "false"}`,
    ]);
    return;
  }
  console.error("usage: one-button-restore-plan.mjs check-inputs");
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
