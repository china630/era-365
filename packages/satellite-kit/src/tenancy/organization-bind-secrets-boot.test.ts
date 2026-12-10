import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, it } from "node:test";
import { onSatelliteBoot, resetOrganizationBindForTests } from "./organization-bind-core";
import {
  managedSecretsRefreshTimerActive,
  stopManagedSecretsRefreshForTests,
} from "../secrets/store";

describe("onSatelliteBoot loads the secrets store in Node", () => {
  const prevNode = process.env.NODE_ENV;
  const prevMaster = process.env.ERA_SECRETS_MASTER_KEY;

  afterEach(async () => {
    resetOrganizationBindForTests();
    if (prevNode === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevNode;
    if (prevMaster === undefined) delete process.env.ERA_SECRETS_MASTER_KEY;
    else process.env.ERA_SECRETS_MASTER_KEY = prevMaster;
    await stopManagedSecretsRefreshForTests();
  });

  it("does not compile a generated require and still starts refresh", async () => {
    const compiled = readFileSync(join(__dirname, "organization-bind-core.js"), "utf8");
    assert.equal(compiled.includes("new Function"), false);
    assert.equal(compiled.includes('require("../secrets/store.js")'), false);
    assert.equal(compiled.includes('require("pg")'), false);
    assert.equal(compiled.includes('require("node:crypto")'), false);
    assert.equal(compiled.includes('from "node:crypto"'), false);
    assert.match(compiled, /createRequire/);
    assert.match(compiled, /bootManagedSecrets/);

    process.env.NODE_ENV = "test";
    delete process.env.ERA_SECRETS_MASTER_KEY;
    const result = await onSatelliteBoot({ prisma: null, pullDesiredState: false });
    assert.equal(result.source, "none");
    assert.equal(managedSecretsRefreshTimerActive(), true);
  });
});
