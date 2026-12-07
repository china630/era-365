import assert from "node:assert/strict";
import test from "node:test";
import { matchShellCommand, pushTouchesProtectedRef } from "../../.cursor/hooks/before-shell.mjs";
import { isDeniedEnvPath } from "../../.cursor/hooks/before-read.mjs";

test("ask on git commit unless era-ship", () => {
  // Pin PC mode. Cloud agents export ERA_CLOUD_AGENT=1, and the default would follow it.
  const pc = { cloud: false };
  assert.equal(matchShellCommand("git commit -m x", pc).permission, "ask");
  assert.equal(matchShellCommand("era-ship.ps1; git commit -m x", pc).permission, "allow");
});

test("deny prisma reset and db push; deny migrate dev without create-only", () => {
  assert.equal(matchShellCommand("npx prisma migrate reset").permission, "deny");
  assert.equal(matchShellCommand("npx prisma db push").permission, "deny");
  assert.equal(matchShellCommand("npx prisma migrate dev --name x").permission, "deny");
  assert.equal(
    matchShellCommand("npx prisma migrate dev --create-only --name x").permission,
    "allow"
  );
});

test("ask docker compose up/build/run and docker run", () => {
  const pc = { cloud: false };
  assert.equal(matchShellCommand("docker compose up -d", pc).permission, "ask");
  assert.equal(matchShellCommand("docker run nginx", pc).permission, "ask");
});

test("ask when maxWorkers > 2", () => {
  const pc = { cloud: false };
  assert.equal(matchShellCommand("npx jest --maxWorkers=4", pc).permission, "ask");
  assert.equal(matchShellCommand("npx jest --maxWorkers=2", pc).permission, "allow");
});

test("default (PC) behaviour is unchanged when cloud is off", () => {
  assert.equal(matchShellCommand("git commit -m x", { cloud: false }).permission, "ask");
  assert.equal(matchShellCommand("docker run nginx", { cloud: false }).permission, "ask");
  assert.equal(matchShellCommand("ssh root@host", { cloud: false }).permission, "allow");
});

test("cloud: commit allowed, ask becomes deny, docker denied", () => {
  const c = { cloud: true };
  assert.equal(matchShellCommand("git commit -m 'feat(clinic): x'", c).permission, "allow");
  assert.equal(matchShellCommand("git stash", c).permission, "deny");
  assert.equal(matchShellCommand("docker compose up -d", c).permission, "deny");
  assert.equal(matchShellCommand("curl https://raw.githubusercontent.com/x/y", c).permission, "deny");
});

test("cloud: push only own branch; never dev/master/main, force, delete", () => {
  const c = { cloud: true };
  assert.equal(matchShellCommand("git push -u origin cursor/clinic-lab-orders", c).permission, "allow");
  assert.equal(matchShellCommand("git push origin cursor/dev-tooling", c).permission, "allow");
  assert.equal(matchShellCommand("git push origin dev", c).permission, "deny");
  assert.equal(matchShellCommand("git push origin HEAD:master", c).permission, "deny");
  assert.equal(matchShellCommand("git push origin HEAD:refs/heads/dev", c).permission, "deny");
  assert.equal(matchShellCommand("git push --force origin cursor/x", c).permission, "deny");
  assert.equal(matchShellCommand("git push origin --delete cursor/x", c).permission, "deny");
  assert.equal(pushTouchesProtectedRef("git push -u origin feature/x"), false);
});

test("cloud: no servers, no publish, no merge", () => {
  const c = { cloud: true };
  assert.equal(matchShellCommand("ssh deploy@host", c).permission, "deny");
  assert.equal(matchShellCommand("node scripts/pull-dbs-from-droplet.mjs", c).permission, "deny");
  assert.equal(matchShellCommand("gh pr merge 12", c).permission, "deny");
  assert.equal(matchShellCommand("pwsh era-ship.ps1 -PublishDev", c).permission, "deny");
});

test("cloud: worker cap follows ERA_CLOUD_MAX_WORKERS (default 2)", () => {
  assert.equal(matchShellCommand("npx jest --maxWorkers=4", { cloud: true }).permission, "deny");
  assert.equal(matchShellCommand("npx jest --maxWorkers=4", { cloud: true, maxWorkers: 4 }).permission, "allow");
  assert.equal(matchShellCommand("npx jest --maxWorkers=2", { cloud: true }).permission, "allow");
});

test("cloud: destructive rules stay denied", () => {
  const c = { cloud: true };
  assert.equal(matchShellCommand("git reset --hard", c).permission, "deny");
  assert.equal(matchShellCommand("npx prisma migrate reset", c).permission, "deny");
  assert.equal(matchShellCommand("npx prisma db push", c).permission, "deny");
});

test("env path deny allowlist", () => {
  assert.equal(isDeniedEnvPath(".env"), true);
  assert.equal(isDeniedEnvPath("era-clinic/.env.local"), true);
  assert.equal(isDeniedEnvPath(".env.example"), false);
  assert.equal(isDeniedEnvPath(".env.ci.example"), false);
});
