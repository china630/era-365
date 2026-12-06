import assert from "node:assert/strict";
import test from "node:test";
import { createStepRunner } from "../lib/ship-step-runner.mjs";

const quiet = { log() {}, error() {} };
const lines = () => {
  const out = [];
  return { out, log: { log: (s) => out.push(s), error: (s) => out.push(s) } };
};

test("fail-fast (default) exits on the first failing step", () => {
  let exited = null;
  const r = createStepRunner({
    exec: (label) => (label === "b" ? 3 : 0),
    exit: (c) => {
      exited = c;
    },
    log: quiet,
  });
  r.run("a");
  r.run("b");
  assert.equal(exited, 3);
  assert.equal(r.summary(), 0);
});

test("keep-going collects all failures and returns 1", () => {
  const l = lines();
  const r = createStepRunner({
    keepGoing: true,
    exec: (label) => (label === "b" || label === "d" ? 1 : 0),
    exit: () => assert.fail("must not exit"),
    log: l.log,
  });
  for (const s of ["a", "b", "c", "d"]) r.run(s);
  assert.equal(r.summary(), 1);
  const text = l.out.join("\n");
  assert.match(text, /FAIL\s+b/);
  assert.match(text, /FAIL\s+d/);
  assert.match(text, /PASS\s+c/);
  assert.match(text, /2 FAIL/);
});

test("keep-going with no failures returns 0", () => {
  const r = createStepRunner({ keepGoing: true, exec: () => 0, log: quiet });
  r.run("a");
  r.run("b");
  assert.equal(r.summary(), 0);
});

test("blockRemaining marks later steps SKIPPED without executing them", () => {
  let executed = [];
  const r = createStepRunner({
    keepGoing: true,
    exec: (label) => {
      executed.push(label);
      return label === "build packages/x" ? 1 : 0;
    },
    log: quiet,
  });
  r.run("scan");
  if (!r.run("build packages/x")) r.blockRemaining();
  r.run("orchestrator test");
  assert.deepEqual(executed, ["scan", "build packages/x"]);
  assert.equal(r.results.at(-1).status, "SKIPPED");
  assert.equal(r.summary(), 1);
});
