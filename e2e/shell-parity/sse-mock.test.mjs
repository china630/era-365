import assert from "node:assert/strict";
import test from "node:test";
import {
  SHELL_PARITY_SSE_BODY,
  isShellParitySseRequest,
  shellParitySseFulfillment,
} from "./sse-mock.mjs";

test("Accept: text/event-stream is an SSE request", () => {
  assert.equal(
    isShellParitySseRequest({
      pathname: "/api/stream/outlet/outlet-demo",
      method: "GET",
      accept: "text/event-stream",
    }),
    true,
  );
});

test("/api/realtime/* is an SSE request even without the Accept header", () => {
  assert.equal(
    isShellParitySseRequest({
      pathname: "/api/realtime/calls",
      method: "GET",
      accept: "*/*",
    }),
    true,
  );
});

test("ordinary JSON GETs stay off the SSE path", () => {
  assert.equal(
    isShellParitySseRequest({
      pathname: "/api/leads",
      method: "GET",
      accept: "application/json",
    }),
    false,
  );
  assert.equal(
    isShellParitySseRequest({
      pathname: "/api/auth/me",
      method: "GET",
      accept: "*/*",
    }),
    false,
  );
});

test("POST is never treated as SSE", () => {
  assert.equal(
    isShellParitySseRequest({
      pathname: "/api/realtime/calls",
      method: "POST",
      accept: "text/event-stream",
    }),
    false,
  );
});

test("fulfillment is an idle event-stream that does not reconnect during a shot", () => {
  const response = shellParitySseFulfillment();
  assert.equal(response.status, 200);
  assert.equal(response.contentType, "text/event-stream; charset=utf-8");
  assert.equal(response.body, SHELL_PARITY_SSE_BODY);
  assert.match(response.body, /^: ok\n/);
  assert.match(response.body, /retry: 86400000\n\n$/);
});
