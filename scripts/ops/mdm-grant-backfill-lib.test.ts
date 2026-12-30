import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import {
  initMdmBackfillRuntime,
  installManagedMdmTokenForTests,
  teardownManagedSecretsForTests,
} from "./mdm-grant-backfill-lib";

const MDM_TOKEN = "mdm-backfill-managed-secret-16"; // secrets-scan:allow test fixture MDM token

describe("mdm grant backfill managed secrets", () => {
  const prevNode = process.env.NODE_ENV;
  const prevCp = process.env.CONTROL_PLANE_URL;
  const prevOrch = process.env.ORCHESTRATOR_EVENT_URL;

  afterEach(() => {
    teardownManagedSecretsForTests();
    if (prevNode === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevNode;
    if (prevCp === undefined) delete process.env.CONTROL_PLANE_URL;
    else process.env.CONTROL_PLANE_URL = prevCp;
    if (prevOrch === undefined) delete process.env.ORCHESTRATOR_EVENT_URL;
    else process.env.ORCHESTRATOR_EVENT_URL = prevOrch;
  });

  it("initMdmBackfillRuntime resolves MDM token without plaintext env", async () => {
    process.env.NODE_ENV = "production";
    process.env.CONTROL_PLANE_URL = "http://127.0.0.1:4000";
    process.env.ORCHESTRATOR_EVENT_URL = "http://127.0.0.1:4000";
    delete process.env.MDM_INTERNAL_SERVICE_TOKEN;
    installManagedMdmTokenForTests(MDM_TOKEN);
    const runtime = await initMdmBackfillRuntime();
    assert.equal(runtime.mdmToken, MDM_TOKEN);
    assert.ok(runtime.orchestratorBaseUrl.includes("127.0.0.1"));
  });
});