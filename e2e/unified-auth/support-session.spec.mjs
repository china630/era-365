import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const repo = path.resolve(import.meta.dirname, "../..");

describe("unified auth support staff BFF (static contract)", () => {
  it("satellite-kit exports support BFF route and defaults", () => {
    const pkg = JSON.parse(
      fs.readFileSync(path.join(repo, "packages/satellite-kit/package.json"), "utf8"),
    );
    assert.ok(pkg.exports["./support/bff-route"]);
    assert.ok(pkg.exports["./support/bff-bindings"]);
    const bindings = fs.readFileSync(
      path.join(repo, "packages/satellite-kit/src/support/support-bff-bindings.ts"),
      "utf8",
    );
    assert.match(bindings, /SUPPORT_BFF_EXPRESS_MOUNT_PATH/);
    assert.match(bindings, /\/api\/support\/\*path/);
    const defaults = fs.readFileSync(
      path.join(repo, "packages/satellite-kit/src/ui/support-chat-defaults.ts"),
      "utf8",
    );
    assert.match(defaults, /cookieSession:\s*true/);
    assert.match(defaults, /apiBase:\s*"\/api\/support"/);
  });

  it("finance shell uses cp cookieSession without accessToken prop", () => {
    const header = fs.readFileSync(
      path.join(repo, "era-finance-core/apps/web/components/layout/Header.tsx"),
      "utf8",
    );
    assert.match(header, /cookieSession/);
    assert.match(header, /apiBase="\/cp"/);
    assert.equal(header.includes("accessToken="), false);
  });

  it("orchestrator web preserves api/cp cookieSession support widget", () => {
    const header = fs.readFileSync(
      path.join(repo, "era-orchestrator/apps/web/components/layout/orch-header.tsx"),
      "utf8",
    );
    assert.match(header, /apiBase="\/api\/cp"/);
    assert.match(header, /cookieSession/);
  });

  it("industry kit routes register support BFF", () => {
    const crm = fs.readFileSync(path.join(repo, "era-crm/nest/kit-routes.ts"), "utf8");
    assert.match(crm, /registerExpressSupportBff/);
    assert.match(crm, /support-bff-config/);
    const crmCfg = fs.readFileSync(path.join(repo, "era-crm/nest/support-bff-config.ts"), "utf8");
    assert.match(crmCfg, /industry_crm/);
    const hotel = fs.readFileSync(
      path.join(repo, "era-hotel-pms/nest/kit-api.controller.ts"),
      "utf8",
    );
    assert.match(hotel, /api\/support\/\*/);
  });

  it("support secrets resolve per-satellite gemini overrides", () => {
    const src = fs.readFileSync(
      path.join(repo, "era-orchestrator/apps/api/src/support/support-secrets.ts"),
      "utf8",
    );
    assert.match(src, /geminiApiKey/);
    assert.match(src, /api_key_secret/);
  });
});