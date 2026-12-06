#!/usr/bin/env node
/**
 * Fail if tracked env-example files hold non-placeholder secrets.
 * Shares logic with: node scripts/check-no-known-secrets.mjs --env-examples
 *
 * Never prints secret values.
 */
import { scanAllEnvExamples } from "./secrets-scrub/env-example-placeholders.mjs";

const hits = scanAllEnvExamples();
for (const h of hits) {
  console.log(`${h.file}:${h.line}  KEY=${h.key}`);
}
console.log(`hits=${hits.length}`);
process.exit(hits.length > 0 ? 1 : 0);
