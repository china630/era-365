import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  assertBackupName,
  assertRollbackTarget,
  formatBackupList,
  formatImageSidecar,
  isRollbackImage,
  parseImageSidecar,
  selectBackupFile,
} from "../one-button-restore-plan.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const script = path.join(root, "scripts/one-button-restore.sh");
const deployPlan = path.join(root, "scripts/one-button-deploy-plan.mjs");
const restorePlan = path.join(root, "scripts/one-button-restore-plan.mjs");

const DIGEST = `sha256:${"ab".repeat(32)}`;

function runRestore(env) {
  return spawnSync("bash", [script], {
    cwd: root,
    env: { ...process.env, ...env },
    encoding: "utf8",
  });
}

function runNode(file, args, env) {
  const childEnv = { ...process.env, ...env };
  delete childEnv.GITHUB_OUTPUT;
  return spawnSync("node", [file, ...args], {
    cwd: root,
    env: childEnv,
    encoding: "utf8",
  });
}

describe("backup selection", () => {
  const files = [
    { name: "clinic-20261201T000000Z.dump", size: 10, mtime: 100 },
    { name: "clinic-pre-restore-20261209T000000Z.dump", size: 20, mtime: 200 },
    { name: "hotel-20261210T000000Z.dump", size: 99, mtime: 999 },
    { name: "clinic-../era_finance.dump", size: 1, mtime: 1000 },
  ];

  it("picks the newest clinic dump and ignores other names", () => {
    assert.equal(selectBackupFile(files, ""), "clinic-pre-restore-20261209T000000Z.dump");
    assert.equal(
      selectBackupFile(files, "clinic-20261201T000000Z.dump"),
      "clinic-20261201T000000Z.dump",
    );
  });

  it("breaks equal mtimes toward the last name", () => {
    assert.equal(
      selectBackupFile(
        [
          { name: "clinic-a.dump", mtime: 5 },
          { name: "clinic-b.dump", mtime: 5 },
        ],
        "",
      ),
      "clinic-b.dump",
    );
  });

  it("refuses a path and a missing file without echoing a secret", () => {
    assert.throws(() => assertBackupName("clinic-ok.dump;must-not-appear"), /refusing backup name/);
    assert.throws(() => selectBackupFile(files, "../clinic-a.dump"), /refusing backup name/);
    assert.throws(
      () => selectBackupFile(files, "clinic-missing.dump"),
      /backup clinic-missing.dump is not in/,
    );
    assert.throws(() => selectBackupFile([], ""), /no clinic dump/);
    try {
      assertBackupName("prefix-must-not-appear.dump");
      assert.fail("expected refusal");
    } catch (error) {
      assert.equal(error.message, "refusing backup name");
      assert.doesNotMatch(error.message, /must-not-appear/);
    }
  });

  it("lists name, size, and date and skips unsafe names", () => {
    assert.deepEqual(formatBackupList(files), [
      "BACKUP name=clinic-20261201T000000Z.dump size=10 date=1970-01-01T00:01:40Z",
      "BACKUP name=clinic-pre-restore-20261209T000000Z.dump size=20 date=1970-01-01T00:03:20Z",
    ]);
    const text = formatBackupList(files).join("\n");
    assert.doesNotMatch(text, /hotel-/);
    assert.doesNotMatch(text, /era_finance/);
  });
});

describe("image sidecar", () => {
  it("round-trips the tag and digest stored beside a dump", () => {
    const text = formatImageSidecar({
      service: "clinic",
      imageTag: "dev-bbbbbbb",
      imageDigest: DIGEST,
      imageRef: "ghcr.io/china630/era-365/clinic:dev-bbbbbbb",
    });
    assert.equal(
      text,
      `service=clinic\nimage_tag=dev-bbbbbbb\nimage_digest=${DIGEST}\nimage_ref=ghcr.io/china630/era-365/clinic:dev-bbbbbbb\n`,
    );
    assert.deepEqual(assertRollbackTarget(text), {
      service: "clinic",
      imageTag: "dev-bbbbbbb",
      imageDigest: DIGEST,
      imageRef: "ghcr.io/china630/era-365/clinic:dev-bbbbbbb",
    });
  });

  it("allows a database restore record that has no digest", () => {
    const parsed = parseImageSidecar("service=clinic\nimage_tag=dev-bbbbbbb\nimage_digest=none\n");
    assert.equal(parsed.imageTag, "dev-bbbbbbb");
    assert.equal(parsed.imageDigest, "");
    assert.throws(() => assertRollbackTarget("image_tag=none\n"), /backup has no image tag/);
  });

  it("refuses a sidecar that is not the clinic image record", () => {
    assert.throws(() => parseImageSidecar("PASSWORD=must-not-appear\n"), (error) => {
      assert.equal(error.message, "refusing image sidecar");
      assert.doesNotMatch(error.message, /must-not-appear/);
      return true;
    });
    assert.throws(() => parseImageSidecar("service=hotel\nimage_tag=dev-bbbbbbb\n"), /refusing image sidecar/);
    assert.throws(() => parseImageSidecar(`image_digest=sha256:short\nimage_tag=dev-bbbbbbb\n`), /refusing image digest/);
    assert.throws(() => isRollbackImage("yes"), /rollback_image must be true or false/);
    assert.equal(isRollbackImage("true"), true);
    assert.equal(isRollbackImage(""), false);
  });
});

describe("restore inputs", () => {
  it("accepts an empty backup name and a rollback flag", () => {
    const result = runNode(restorePlan, ["check-inputs"], {
      INPUT_BACKUP: "",
      INPUT_ROLLBACK: "false",
      INPUT_DRY_RUN: "true",
    });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /^service=clinic$/m);
    assert.match(result.stdout, /^backup=$/m);
    assert.match(result.stdout, /^rollback_image=false$/m);
    assert.match(result.stdout, /^dry_run=true$/m);
  });

  it("rejects a backup name that is not a clinic dump file", () => {
    const result = runNode(restorePlan, ["check-inputs"], {
      INPUT_BACKUP: "clinic-ok.dump;must-not-appear",
      INPUT_ROLLBACK: "false",
      INPUT_DRY_RUN: "false",
    });
    assert.equal(result.status, 2);
    assert.match(result.stderr, /refusing backup name/);
    assert.doesNotMatch(result.stderr, /must-not-appear/);
    assert.doesNotMatch(result.stdout, /must-not-appear/);
  });

  it("uses the same rotation window as deploy", () => {
    const blocked = runNode(deployPlan, ["guard-window"], {
      DRY_RUN: "true",
      ONE_BUTTON_NOW_HHMM: "02:08",
      ONE_BUTTON_ACTION: "restore",
    });
    assert.equal(blocked.status, 3);
    assert.match(blocked.stderr, /refusing restore at 02:08 Asia\/Baku/);

    const open = runNode(deployPlan, ["guard-window"], {
      DRY_RUN: "true",
      ONE_BUTTON_NOW_HHMM: "02:45",
      ONE_BUTTON_ACTION: "restore",
    });
    assert.equal(open.status, 0, open.stderr);
    assert.match(open.stdout, /rotation-window=clear \(02:45 Asia\/Baku\)/);
  });
});

describe("dry run shell", () => {
  it("prints the restore plan and does not SSH", () => {
    const result = runRestore({
      DRY_RUN: "true",
      SERVICE: "clinic",
      BACKUP_FILE: "clinic-20261209T000000Z.dump",
      ROLLBACK_IMAGE: "true",
      ONE_BUTTON_NOW_HHMM: "12:00",
      GHCR_PULL_TOKEN: "must-not-appear",
    });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /plan: no SSH and no docker/);
    assert.match(result.stdout, /do not write \.env or ENV_FILE/);
    assert.match(result.stdout, /name, size, date/);
    assert.match(result.stdout, /clinic-pre-restore-<timestamp>\.dump and abort if that dump fails/);
    assert.match(result.stdout, /docker stop era-clinic only, then pg_restore into era_clinic only/);
    assert.match(result.stdout, /data written to the clinic database after the chosen dump is lost/);
    assert.match(result.stdout, /pull the image tag and digest stored beside the dump/);
    assert.match(result.stdout, /ONE_BUTTON backup=clinic-20261209T000000Z.dump/);
    assert.match(result.stdout, /ONE_BUTTON rollback_image=true/);
    assert.match(result.stdout, /ONE_BUTTON env_file=unchanged/);
    assert.match(result.stdout, /require restart count 0/);
    assert.doesNotMatch(result.stdout, /must-not-appear/);
    assert.doesNotMatch(result.stderr, /must-not-appear/);
  });

  it("defaults to the latest clinic dump and keeps the running image", () => {
    const result = runRestore({
      DRY_RUN: "true",
      SERVICE: "clinic",
      ROLLBACK_IMAGE: "false",
      ONE_BUTTON_NOW_HHMM: "02:45",
    });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /ONE_BUTTON backup=latest-clinic-dump/);
    assert.match(result.stdout, /recreate era-clinic from the image tag already running, without pull/);
  });

  it("refuses the rotation window, a disabled service, a bad name, and a bad flag", () => {
    const windowed = runRestore({
      DRY_RUN: "true",
      SERVICE: "clinic",
      ONE_BUTTON_NOW_HHMM: "02:00",
    });
    assert.equal(windowed.status, 3);
    assert.match(windowed.stderr, /secret rotation/);

    const hotel = runRestore({
      DRY_RUN: "true",
      SERVICE: "hotel-pms",
      ONE_BUTTON_NOW_HHMM: "12:00",
    });
    assert.equal(hotel.status, 2);
    assert.match(hotel.stderr, /not enabled/);

    const bad = runRestore({
      DRY_RUN: "true",
      SERVICE: "clinic",
      BACKUP_FILE: "clinic-ok.dump;must-not-appear",
      ONE_BUTTON_NOW_HHMM: "12:00",
    });
    assert.equal(bad.status, 2);
    assert.match(bad.stderr, /refusing backup name/);
    assert.doesNotMatch(`${bad.stdout}\n${bad.stderr}`, /must-not-appear/);

    const flag = runRestore({
      DRY_RUN: "true",
      SERVICE: "clinic",
      ROLLBACK_IMAGE: "yes",
      ONE_BUTTON_NOW_HHMM: "12:00",
    });
    assert.equal(flag.status, 2);
    assert.match(flag.stderr, /rollback_image must be true or false/);
  });

  it("stops only the clinic container", () => {
    const source = fs.readFileSync(script, "utf8");
    const stops = source
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line.includes("docker stop") && !line.startsWith("echo "));
    assert.deepEqual(stops, ['if ! docker stop -t 30 "$container" >/dev/null; then']);
    assert.doesNotMatch(source, /docker compose down/);
    assert.doesNotMatch(source, /docker stop[^\n]*postgres/);
    assert.match(source, /--no-deps --pull never --force-recreate/);
    assert.match(source, /image_tag=/);
    assert.match(source, /image_digest=/);
  });
});
