import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";

describe("PageHeader title row", () => {
  it("keeps a fixed-height title line with actions on that line", () => {
    const src = fs.readFileSync(path.join(__dirname, "../../src/ui/page-header.tsx"), "utf8");
    assert.match(src, /flex h-8 flex-nowrap items-start justify-between gap-3/);
    assert.match(src, /leading-7/);
    assert.doesNotMatch(src, /flex-wrap items-start/);
    assert.doesNotMatch(src, /items-center justify-between/);
  });

  it("shares the header inset with the page column", () => {
    const tokens = fs.readFileSync(path.join(__dirname, "../../src/ui/tokens/components.ts"), "utf8");
    const header = fs.readFileSync(path.join(__dirname, "../../src/ui/era-app-header.tsx"), "utf8");
    const main = fs.readFileSync(path.join(__dirname, "../../src/ui/era-ops-content.tsx"), "utf8");
    assert.match(tokens, /APP_SHELL_INLINE_PAD_CLASS = "px-3 sm:px-6"/);
    assert.match(tokens, /\$\{APP_SHELL_INLINE_PAD_CLASS\} pt-3 pb-24/);
    assert.match(tokens, /era-page-container flex min-h-0 w-full min-w-0 max-w-none flex-1 flex-col/);
    assert.match(header, /APP_SHELL_INLINE_PAD_CLASS/);
    assert.doesNotMatch(header, /px-3 sm:px-6/);
    assert.match(main, /PAGE_CONTAINER_CLASS/);
  });
});
