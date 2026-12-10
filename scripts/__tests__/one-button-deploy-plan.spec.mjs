import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  assertImageTag,
  bakuNowHHMM,
  imageReference,
  isSecretRotationWindow,
  latestDevShaTag,
  resolveService,
  selectImageTag,
  tagPresent,
} from "../one-button-deploy-plan.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const script = path.join(root, "scripts/one-button-deploy.sh");

function runDeploy(env) {
  return spawnSync("bash", [script], {
    cwd: root,
    env: { ...process.env, ...env },
    encoding: "utf8",
  });
}

describe("rotation window", () => {
  it("blocks 02:00 through 02:44 Asia/Baku and allows 02:45", () => {
    assert.equal(isSecretRotationWindow("01:59"), false);
    assert.equal(isSecretRotationWindow("02:00"), true);
    assert.equal(isSecretRotationWindow("02:08"), true);
    assert.equal(isSecretRotationWindow("02:44"), true);
    assert.equal(isSecretRotationWindow("02:45"), false);
    assert.equal(isSecretRotationWindow("03:42"), false);
  });

  it("uses the injected clock only for a dry run", () => {
    assert.equal(
      bakuNowHHMM({ DRY_RUN: "true", ONE_BUTTON_NOW_HHMM: "02:08" }),
      "02:08",
    );
    const live = bakuNowHHMM({ DRY_RUN: "false", ONE_BUTTON_NOW_HHMM: "99:99" });
    assert.notEqual(live, "99:99");
    assert.match(live, /^([01]\d|2[0-3]):[0-5]\d$/);
  });
});

describe("image tag selection", () => {
  const versions = [
    {
      created_at: "2026-12-01T00:00:00Z",
      metadata: { container: { tags: ["dev-aaaaaaa", "sha-aaaaaaa", "dev"] } },
    },
    {
      created_at: "2026-12-09T00:00:00Z",
      metadata: { container: { tags: ["dev-bbbbbbb", "sha-bbbbbbb"] } },
    },
  ];

  it("picks the newest dev-<sha> when the dispatch tag is empty", () => {
    assert.equal(latestDevShaTag(versions), "dev-bbbbbbb");
    assert.equal(
      selectImageTag({
        explicit: "",
        eventName: "workflow_dispatch",
        refName: "dev",
        sha: "deadbeef",
        versions,
      }),
      "dev-bbbbbbb",
    );
  });

  it("keeps an explicit tag and uses master-<sha> on a master push", () => {
    assert.equal(
      selectImageTag({
        explicit: "sha-ccccccc",
        eventName: "workflow_dispatch",
        refName: "dev",
        sha: "abc",
        versions,
      }),
      "sha-ccccccc",
    );
    assert.equal(
      selectImageTag({
        explicit: "",
        eventName: "push",
        refName: "master",
        sha: "0123456789abcdef",
        versions,
      }),
      "master-0123456",
    );
  });

  it("rejects tags that are not a single GHCR tag", () => {
    assert.throws(() => assertImageTag("dev-abc;rm"), /refusing image tag/);
    assert.throws(() => assertImageTag("../clinic"), /refusing image tag/);
    assert.equal(tagPresent(versions, "sha-bbbbbbb"), true);
    assert.equal(tagPresent(versions, "dev-ccccccc"), false);
  });

  it("builds the same image path as build-images.yml", () => {
    assert.equal(
      imageReference({
        owner: "China630",
        repository: "china630/era-365",
        service: "clinic",
        tag: "dev-bbbbbbb",
      }),
      "ghcr.io/china630/era-365/clinic:dev-bbbbbbb",
    );
  });
});

describe("service catalog", () => {
  it("enables clinic only", () => {
    assert.equal(resolveService("clinic").container, "era-clinic");
    assert.equal(resolveService("clinic").database, "era_clinic");
    assert.throws(() => resolveService("hotel-pms"), /not enabled/);
  });
});

describe("dry run shell", () => {
  it("prints the plan and does not SSH", () => {
    const result = runDeploy({
      DRY_RUN: "true",
      SERVICE: "clinic",
      IMAGE_TAG: "dev-bbbbbbb",
      IMAGE: "ghcr.io/china630/era-365/clinic:dev-bbbbbbb",
      ONE_BUTTON_NOW_HHMM: "12:00",
      GHCR_PULL_TOKEN: "must-not-appear",
    });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /plan: no SSH and no docker/);
    assert.match(result.stdout, /do not write \.env or ENV_FILE/);
    assert.match(result.stdout, /ONE_BUTTON dry_run=true/);
    assert.match(result.stdout, /ONE_BUTTON env_file=unchanged/);
    assert.match(result.stdout, /ONE_BUTTON image_tag=dev-bbbbbbb/);
    assert.match(result.stdout, /ONE_BUTTON rollback=no/);
    assert.match(result.stdout, /pg_dump era_clinic/);
    assert.match(result.stdout, /image tag and digest beside the dump/);
    assert.match(result.stdout, /ONE_BUTTON image_digest=recorded-on-droplet/);
    assert.match(result.stdout, /up -d --no-deps clinic/);
    assert.doesNotMatch(result.stdout, /must-not-appear/);
    assert.doesNotMatch(result.stderr, /must-not-appear/);
  });

  it("refuses the rotation window, a disabled service, and a bad tag", () => {
    const windowed = runDeploy({
      DRY_RUN: "true",
      SERVICE: "clinic",
      IMAGE_TAG: "dev-bbbbbbb",
      ONE_BUTTON_NOW_HHMM: "02:08",
    });
    assert.equal(windowed.status, 3);
    assert.match(windowed.stderr, /secret rotation/);

    const allowed = runDeploy({
      DRY_RUN: "true",
      SERVICE: "clinic",
      IMAGE_TAG: "dev-bbbbbbb",
      ONE_BUTTON_NOW_HHMM: "02:45",
    });
    assert.equal(allowed.status, 0, allowed.stderr);

    const hotel = runDeploy({
      DRY_RUN: "true",
      SERVICE: "hotel-pms",
      IMAGE_TAG: "dev-bbbbbbb",
      ONE_BUTTON_NOW_HHMM: "12:00",
    });
    assert.equal(hotel.status, 2);
    assert.match(hotel.stderr, /not enabled/);

    const bad = runDeploy({
      DRY_RUN: "true",
      SERVICE: "clinic",
      IMAGE_TAG: "dev-abc;rm",
      ONE_BUTTON_NOW_HHMM: "12:00",
    });
    assert.equal(bad.status, 2);
  });
});
