import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { isSatelliteEvent } from "@era/contracts";
import {
  assertEnvServiceToken,
  organizationIdOnIncomingRequest,
  publishToOrchestratorGateway,
  runInSatelliteTenant,
} from "@era/satellite-kit";
import { nestHeader, sendJson, sendRouteError, withCrmPublicHttp } from "../bridge";

/** SEC-SAT-01: require service token; never trust client organizationId or the process bind. */

export function register(http: { get: Function; post: Function; put: Function; patch: Function; delete: Function }) {
  http.post("/api/events/dispatch", async (httpReq, httpRes) => {
    try {
      await withCrmPublicHttp(httpReq, async () => {
        const req = {
          headers: { get: (name: string) => nestHeader(httpReq, name) },
        };

        const authz = assertEnvServiceToken({
          expectedEnvKeys: ["SATELLITE_EVENT_SERVICE_TOKEN"],
          authorization: req.headers.get("authorization"),
          xServiceToken: req.headers.get("x-service-token"),
          allowOpenInNonProduction: false,
        });
        if (!authz.ok) {
          sendJson(httpRes, { ok: false, error: authz.error }, authz.status ?? 401);
          return;
        }

        const organizationId = organizationIdOnIncomingRequest(req);
        if (!organizationId) {
          sendJson(httpRes, { ok: false, error: "organizationId is not bound on this request" }, 400);
          return;
        }

        const body = httpReq.body as Record<string, unknown>;
        const event = {
          ...body,
          organizationId,
          correlationId:
            typeof body.correlationId === "string" ? body.correlationId : randomUUID(),
          occurredAt:
            typeof body.occurredAt === "string" ? body.occurredAt : new Date().toISOString(),
        };
        if (!isSatelliteEvent(event)) {
          sendJson(httpRes, { ok: false, error: "Unknown or invalid satellite event type" }, 400);
          return;
        }

        await runInSatelliteTenant(organizationId, async () => {
          const result = await publishToOrchestratorGateway(event as Record<string, unknown>);
          if (!result.ok) {
            sendJson(httpRes, { ok: false, error: result.error }, 502);
            return;
          }
          sendJson(httpRes, { ok: true, event });
        });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  });
}
