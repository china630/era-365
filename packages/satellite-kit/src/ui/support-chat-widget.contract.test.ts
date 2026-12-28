import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

const uiSrc = join(__dirname, "../../src/ui");

describe("support widget shell contract", () => {
  it("mounts a closed header launcher, not a floating shell corner control", () => {
    const widget = readFileSync(join(uiSrc, "SupportChatWidget.tsx"), "utf8");
    const shell = readFileSync(join(uiSrc, "era-app-shell-layout.tsx"), "utf8");
    const header = readFileSync(join(uiSrc, "era-app-header.tsx"), "utf8");
    const routeShell = readFileSync(join(uiSrc, "era-app-route-shell.tsx"), "utf8");
    assert.equal(widget.includes('role="dialog"'), false);
    assert.equal(widget.includes("role='dialog'"), false);
    assert.equal(widget.includes("inset-0"), true);
    assert.equal(widget.includes("fixed bottom-24"), false);
    assert.equal(widget.includes("data-era-support-launcher"), true);
    assert.equal(widget.includes("useState(false)"), true);
    assert.equal(shell.includes("<SupportChatWidget"), false);
    assert.equal(header.includes("support"), true);
    assert.equal(routeShell.includes("<SupportChatWidget"), true);
    assert.equal(routeShell.includes("support={supportLauncher}"), true);
  });
});