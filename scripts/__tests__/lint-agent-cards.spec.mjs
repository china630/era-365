import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { lintAgentCards } from "../lint-agent-cards.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

const SECRET = [
  /\b(password|passwd|api[_-]?key|secret|token)\s*[:=]\s*\S+/i,
  /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i,
  /(?:\+|00)\d[\d\s()-]{8,}\d/,
];

function hits(text) {
  return SECRET.filter((re) => re.test(text)).length;
}

test("secret patterns catch a password and an email", () => {
  assert.ok(hits("password: CHANGE_ME_example") > 0);
  assert.ok(hits("user@example.com") > 0);
});

test("secret patterns ignore ordinary card prose", () => {
  assert.equal(hits("public **3203** and npm run lint"), 0);
});

test("repo agent cards pass", () => {
  const errors = lintAgentCards(root);
  assert.deepEqual(errors, []);
});
