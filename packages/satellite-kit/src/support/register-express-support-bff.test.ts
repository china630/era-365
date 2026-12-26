import assert from "node:assert/strict";
import express from "express";
import { describe, it } from "node:test";
import { SUPPORT_BFF_EXPRESS_MOUNT_PATH, configureSupportBff } from "./support-bff-bindings";
import { registerExpressSupportBff } from "./register-express-support-bff";

describe("registerExpressSupportBff", () => {
  it("registers GET and POST on a real Express router and forwards", async () => {
    configureSupportBff({
      satelliteKey: "industry_crm",
      loadStaffUser: async () => null,
    });

    const router = express.Router();
    const hits: Array<{ method: string; url: string }> = [];
    const bridge = {
      runWithNestHttp: async <T>(_req: unknown, fn: () => Promise<T>) => fn(),
      runWithStaffTenantIfPresent: async <T>(_req: unknown, fn: () => Promise<T>) => fn(),
      sendWebResponse: async (res: unknown, web: globalThis.Response) => {
        const httpRes = res as express.Response;
        httpRes.status(web.status);
        httpRes.setHeader("content-type", web.headers.get("content-type") ?? "application/json");
        httpRes.end(await web.text());
      },
      sendRouteError: async (res: unknown) => {
        (res as express.Response).status(500).end("err");
      },
    };

    registerExpressSupportBff(
      {
        get: (path, handler) => {
          router.get(path, (req, res) => {
            hits.push({ method: "GET", url: req.url });
            return handler(req, res);
          });
        },
        post: (path, handler) => {
          router.post(path, (req, res) => {
            hits.push({ method: "POST", url: req.url });
            return handler(req, res);
          });
        },
      },
      bridge,
    );

    assert.equal(SUPPORT_BFF_EXPRESS_MOUNT_PATH, "/api/support/*path");

    const app = express();
    app.use(express.json());
    app.use(router);

    await new Promise<void>((resolve, reject) => {
      const server = app.listen(0, async () => {
        try {
          const port = (server.address() as { port: number }).port;
          const getRes = await fetch(`http://127.0.0.1:${port}/api/support/v1/support/conversations`);
          assert.equal(getRes.status, 401);
          const postRes = await fetch(`http://127.0.0.1:${port}/api/support/v1/support/conversations`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: "{}",
          });
          assert.equal(postRes.status, 401);
          assert.deepEqual(
            hits.map((h) => h.method),
            ["GET", "POST"],
          );
          server.close(() => resolve());
        } catch (err) {
          server.close(() => reject(err));
        }
      });
    });
  });
});