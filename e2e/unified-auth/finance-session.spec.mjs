/**
 * Unified staff auth — Finance web BFF cookie contract (smoke).
 * Full multi-org/holding flows land in CI ecosystem-smoke post PR3 merge.
 */
import assert from "node:assert/strict";
import { staffSessionCookieName } from "@era/contracts/auth";

assert.equal(staffSessionCookieName("finance_core"), "era_finance_session");
console.log("finance-session.spec.mjs: ok");