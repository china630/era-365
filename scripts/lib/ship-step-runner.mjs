/**
 * Step runner for era-ship-prepush.
 * Default: fail-fast (process exit on the first failing step, hook behaviour unchanged).
 * keepGoing: record every step, continue, print a PASS/FAIL/SKIPPED table, exit 1 on any FAIL.
 */
export function createStepRunner({ keepGoing = false, exec, exit = process.exit, log = console }) {
  const results = [];
  let blocked = false;

  function run(label, ...rest) {
    if (blocked) {
      log.log(`\n==> ${label}\n    SKIPPED (dependency failed)`);
      results.push({ label, status: "SKIPPED" });
      return false;
    }
    log.log(`\n==> ${label}`);
    const code = exec(label, ...rest);
    if (code !== 0) {
      log.error(`FAIL: ${label}`);
      results.push({ label, status: "FAIL", code });
      if (!keepGoing) exit(code || 1);
      return false;
    }
    results.push({ label, status: "PASS" });
    return true;
  }

  /** Later steps are reported as SKIPPED (e.g. packages/* build failed). */
  function blockRemaining() {
    if (keepGoing) blocked = true;
  }

  function summary() {
    if (!keepGoing) return 0;
    log.log("\n==> prepush summary (--keep-going)");
    for (const r of results) log.log(`  ${r.status.padEnd(7)} ${r.label}`);
    const failed = results.filter((r) => r.status === "FAIL");
    const skipped = results.filter((r) => r.status === "SKIPPED");
    log.log(
      `  total ${results.length}: ${results.length - failed.length - skipped.length} PASS, ` +
        `${failed.length} FAIL, ${skipped.length} SKIPPED`,
    );
    return failed.length > 0 ? 1 : 0;
  }

  return { run, blockRemaining, summary, results };
}
